use zyliad_core::config::Config;
use zyliad_core::models::{Generation, Job, ProviderJob};
use zyliad_core::supabase::{eq, select_all, Supabase};
use zyliad_media::pipeline::fail_generation;
use zyliad_providers::ProviderRegistry;

pub async fn reconcile(config: &Config, supabase: &Supabase, token: &str) -> anyhow::Result<()> {
    reconcile_provider_jobs(config, supabase, token).await?;
    reconcile_stuck_jobs(supabase, token).await?;
    reconcile_stuck_generations(supabase, token).await?;
    Ok(())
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
            &format!("{}&status=in.(submitted,processing,unknown)&limit=20", select_all()),
        )
        .await
        .map_err(|e| anyhow::anyhow!(e.to_string()))?;

    let providers = ProviderRegistry::from_config(config);
    for job in jobs {
        let Some(external_id) = job.external_job_id.clone() else {
            continue;
        };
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

    let cutoff = chrono::Utc::now() - chrono::Duration::minutes(15);
    for job in jobs {
        if job.locked_at.map(|locked| locked > cutoff).unwrap_or(false) {
            continue;
        }
        if job.attempts >= 2 {
            let _ = supabase
                .update::<serde_json::Value>(
                    token,
                    "jobs",
                    &eq("id", job.id),
                    serde_json::json!({ "status": "failed", "last_error": "job bloqué" }),
                )
                .await;
        } else {
            let _ = supabase
                .update::<serde_json::Value>(
                    token,
                    "jobs",
                    &eq("id", job.id),
                    serde_json::json!({ "status": "queued", "last_error": "reconciler requeue" }),
                )
                .await;
        }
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

    let cutoff = chrono::Utc::now() - chrono::Duration::minutes(20);
    for generation in generations {
        if generation.created_at < cutoff {
            fail_generation(
                supabase,
                token,
                generation.id,
                "Génération bloquée, relancez la production.",
            )
            .await;
        }
    }
    Ok(())
}
