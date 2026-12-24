use zyliad_core::config::Config;
use zyliad_core::models::{Generation, Job, ProviderJob, Workspace};
use zyliad_core::supabase::{eq, select_all, Supabase};
use zyliad_media::pipeline::fail_generation;
use zyliad_providers::video::is_server_issued_job_id;
use zyliad_providers::ProviderRegistry;

use crate::jobs::{
    generation_belongs_to_job, generation_is_stuck, generation_workspace_relation_ok,
    lock_is_fresh, provider_job_belongs_to_generation, status_after_stale_lock,
};

pub async fn reconcile(config: &Config, supabase: &Supabase, token: &str) -> anyhow::Result<()> {
    reconcile_provider_jobs(config, supabase, token).await?;
    reconcile_stuck_jobs(supabase, token).await?;
    reconcile_stuck_generations(supabase, token).await?;
    Ok(())
}

async fn load_generation(
    supabase: &Supabase,
    token: &str,
    generation_id: impl ToString,
) -> anyhow::Result<Option<Generation>> {
    let generations: Vec<Generation> = supabase
        .select(
            token,
            "generations",
            &format!("{}&{}", select_all(), eq("id", generation_id.to_string())),
        )
        .await
        .map_err(|e| anyhow::anyhow!(e.to_string()))?;
    Ok(generations.into_iter().next())
}

async fn workspace_exists(
    supabase: &Supabase,
    token: &str,
    workspace_id: impl ToString,
) -> anyhow::Result<bool> {
    let rows: Vec<Workspace> = supabase
        .select(
            token,
            "workspaces",
            &format!("{}&{}", select_all(), eq("id", workspace_id.to_string())),
        )
        .await
        .map_err(|e| anyhow::anyhow!(e.to_string()))?;
    Ok(!rows.is_empty())
}

async fn creator_is_workspace_member(
    supabase: &Supabase,
    token: &str,
    generation: &Generation,
) -> anyhow::Result<bool> {
    let rows: Vec<serde_json::Value> = supabase
        .select(
            token,
            "workspace_members",
            &format!(
                "select=workspace_id,user_id&{}&{}",
                eq("workspace_id", generation.workspace_id),
                eq("user_id", generation.created_by)
            ),
        )
        .await
        .map_err(|e| anyhow::anyhow!(e.to_string()))?;
    Ok(rows.iter().any(|row| {
        row.get("workspace_id").and_then(|value| value.as_str())
            == Some(&generation.workspace_id.to_string())
            && row.get("user_id").and_then(|value| value.as_str())
                == Some(&generation.created_by.to_string())
    }))
}

async fn generation_relations_ok(
    supabase: &Supabase,
    token: &str,
    generation: &Generation,
) -> anyhow::Result<bool> {
    let exists = workspace_exists(supabase, token, generation.workspace_id).await?;
    let member = creator_is_workspace_member(supabase, token, generation).await?;
    Ok(generation_workspace_relation_ok(exists, member))
}

async fn reconcile_provider_jobs(
    config: &Config,
    supabase: &Supabase,
    token: &str,
) -> anyhow::Result<()> {
    let jobs: Vec<ProviderJob> = supabase
        .select(
            token,
            "provider_jobs",
            &format!(
                "{}&status=in.(submitted,processing,unknown)&limit=20",
                select_all()
            ),
        )
        .await
        .map_err(|e| anyhow::anyhow!(e.to_string()))?;

    let providers = ProviderRegistry::from_config(config);
    for job in jobs {
        let Some(generation) = load_generation(supabase, token, job.generation_id).await? else {
            tracing::warn!(
                provider_job_id = %job.id,
                "skipped provider job whose generation is missing"
            );
            continue;
        };
        if !provider_job_belongs_to_generation(generation.workspace_id, job.workspace_id) {
            tracing::warn!(
                provider_job_id = %job.id,
                "skipped provider job whose workspace does not match the generation"
            );
            continue;
        }
        if !generation_relations_ok(supabase, token, &generation).await? {
            tracing::warn!(
                provider_job_id = %job.id,
                "skipped provider job whose generation/workspace relation is invalid"
            );
            continue;
        }

        let Some(external_id) = job.external_job_id.clone() else {
            continue;
        };
        if !is_server_issued_job_id(&job.provider, &external_id) {
            tracing::warn!(
                provider_job_id = %job.id,
                "rejected provider job id that is not a server-issued identifier"
            );
            let _ = supabase
                .update::<serde_json::Value>(
                    token,
                    "provider_jobs",
                    &eq("id", job.id),
                    serde_json::json!({
                        "status": "failed",
                        "error_message": "invalid provider job id",
                        "last_checked_at": chrono::Utc::now()
                    }),
                )
                .await;
            continue;
        }
        match providers.video.get_status(&external_id).await {
            Ok(status) => {
                let mapped = match status.status.as_str() {
                    "succeeded" | "succeed" | "completed" => "succeeded",
                    "failed" | "error" => "failed",
                    _ => "processing",
                };
                let _ = supabase
                    .update::<serde_json::Value>(
                        token,
                        "provider_jobs",
                        &eq("id", job.id),
                        serde_json::json!({
                            "status": mapped,
                            "last_checked_at": chrono::Utc::now(),
                            "response_payload": { "status": status.status, "output_url": status.output_url }
                        }),
                    )
                    .await;
            }
            Err(err) => {
                tracing::warn!(provider_job_id = %job.id, "provider poll failed: {err}");
            }
        }
    }
    Ok(())
}

async fn reconcile_stuck_jobs(supabase: &Supabase, token: &str) -> anyhow::Result<()> {
    let jobs: Vec<Job> = supabase
        .select(
            token,
            "jobs",
            &format!("{}&{}&limit=20", select_all(), eq("status", "running")),
        )
        .await
        .map_err(|e| anyhow::anyhow!(e.to_string()))?;

    let now = chrono::Utc::now();
    for job in jobs {
        if lock_is_fresh(job.locked_at, now) {
            continue;
        }
        if let Some(generation_id) = job.generation_id {
            let Some(generation) = load_generation(supabase, token, generation_id).await? else {
                tracing::warn!(job_id = %job.id, "skipped stale job whose generation is missing");
                continue;
            };
            if !generation_belongs_to_job(generation.workspace_id, job.workspace_id) {
                tracing::warn!(
                    job_id = %job.id,
                    "skipped stale job whose generation workspace does not match"
                );
                continue;
            }
            if !generation_relations_ok(supabase, token, &generation).await? {
                tracing::warn!(
                    job_id = %job.id,
                    "skipped stale job whose generation/workspace relation is invalid"
                );
                continue;
            }
        } else {
            tracing::warn!(job_id = %job.id, "failing stale job with no generation_id");
            let _ = supabase
                .update::<serde_json::Value>(
                    token,
                    "jobs",
                    &format!("{}&{}", eq("id", job.id), eq("status", "running")),
                    serde_json::json!({
                        "status": "failed",
                        "last_error": "invalid job claim"
                    }),
                )
                .await;
            continue;
        }
        let status = status_after_stale_lock(job.attempts);
        let last_error = if status == "failed" {
            "job bloqué"
        } else {
            "reconciler requeue"
        };
        let _ = supabase
            .update::<serde_json::Value>(
                token,
                "jobs",
                &format!("{}&{}", eq("id", job.id), eq("status", "running")),
                serde_json::json!({ "status": status, "last_error": last_error }),
            )
            .await;
    }
    Ok(())
}

async fn reconcile_stuck_generations(supabase: &Supabase, token: &str) -> anyhow::Result<()> {
    let generations: Vec<Generation> = supabase
        .select(
            token,
            "generations",
            &format!(
                "{}&status=in.(planning,writing,storyboarding,generating_assets,generating_video,audio_processing,assembling,exporting)&limit=20",
                select_all()
            ),
        )
        .await
        .map_err(|e| anyhow::anyhow!(e.to_string()))?;

    let now = chrono::Utc::now();
    for generation in generations {
        if !generation_is_stuck(generation.created_at, now) {
            continue;
        }
        if !generation_relations_ok(supabase, token, &generation).await? {
            tracing::warn!(
                generation_id = %generation.id,
                "skipped stuck generation whose workspace relation is invalid"
            );
            continue;
        }
        fail_generation(
            supabase,
            token,
            generation.id,
            "Génération bloquée, relancez la production.",
        )
        .await;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::jobs::{generation_belongs_to_job, provider_job_belongs_to_generation};

    #[derive(Clone, Copy, Debug, PartialEq, Eq)]
    struct WorkspaceId(u8);

    #[test]
    fn reconciler_requires_matching_generation_workspace() {
        let workspace = WorkspaceId(1);
        assert!(generation_belongs_to_job(workspace, Some(workspace)));
        assert!(!generation_belongs_to_job(workspace, Some(WorkspaceId(2))));
        assert!(provider_job_belongs_to_generation(workspace, workspace));
        assert!(!provider_job_belongs_to_generation(
            workspace,
            WorkspaceId(2)
        ));
        assert!(generation_workspace_relation_ok(true, true));
        assert!(!generation_workspace_relation_ok(false, true));
    }
}
