//! `zyliad-worker` loop. Requires `SUPABASE_SECRET_KEY`. Claims queued `jobs`
//! (`generation.run`, `generation.reassemble`, `shot.regenerate`), runs the
//! reconciler, and processes editor export jobs. Sleeps 15s when the key is absent.

mod jobs;
mod reconciler;

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use tracing_subscriber::EnvFilter;
use zyliad_core::config::Config;
use zyliad_core::error::AppError;
use zyliad_core::models::{Generation, Job};
use zyliad_core::supabase::{eq, select_all, Supabase};
use zyliad_media::pipeline::{fail_generation, reassemble, regenerate_shot, run_generation};

static CLAIM_RPC_MISSING: AtomicBool = AtomicBool::new(false);

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::from_default_env().add_directive("info".parse()?))
        .init();

    let config = Config::from_env()?;
    let supabase = Supabase::new(&config);
    tracing::info!("Zyliad worker started");

    loop {
        if let Some(token) = supabase.service_token() {
            if let Err(err) = tick(&config, &supabase, token).await {
                tracing::error!("worker tick failed: {err:?}");
            }
            if let Err(err) = reconciler::reconcile(&config, &supabase, token).await {
                tracing::error!("reconciler failed: {err:?}");
            }
            let runtime = zyliad_media::editor_runtime::EditorRuntime::new();
            if let Err(err) = zyliad_media::editor_runtime::process_available_jobs(
                &config,
                &supabase,
                &runtime,
                std::sync::Arc::new(|_| {
                    std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false))
                }),
                std::sync::Arc::new(|_, _| {}),
            )
            .await
            {
                tracing::error!("editor export tick failed: {err:?}");
            }
        } else {
            tracing::warn!(
                "SUPABASE_SECRET_KEY absent: le worker attend la clé service. L'API traite déjà les générations en local."
            );
            tokio::time::sleep(Duration::from_secs(15)).await;
            continue;
        }
        tokio::time::sleep(Duration::from_secs(2)).await;
    }
}

async fn tick(config: &Config, supabase: &Supabase, token: &str) -> anyhow::Result<()> {
    let Some((job, attempts_before_claim)) = claim_next_job(supabase, token).await? else {
        return Ok(());
    };

    let mut generation_authorized = false;
    let result = match (job.kind.as_str(), job.generation_id) {
        ("generation.run", Some(generation_id)) => {
            match authorize_job_generation(supabase, token, &job, generation_id, None).await {
                Ok(()) => {
                    generation_authorized = true;
                    run_generation(config, supabase, token, generation_id).await
                }
                Err(err) => Err(err),
            }
        }
        ("generation.reassemble", Some(generation_id)) => {
            match authorize_job_generation(supabase, token, &job, generation_id, None).await {
                Ok(()) => {
                    generation_authorized = true;
                    reassemble(config, supabase, token, generation_id).await
                }
                Err(err) => Err(err),
            }
        }
        ("shot.regenerate", Some(generation_id)) => {
            let shot_id = jobs::shot_id_from_payload(&job.payload);
            match authorize_job_generation(supabase, token, &job, generation_id, Some(shot_id))
                .await
            {
                Ok(()) => {
                    generation_authorized = true;
                    regenerate_shot(config, supabase, token, generation_id, shot_id).await
                }
                Err(err) => Err(err),
            }
        }
        _ => Err(anyhow::anyhow!("invalid job kind or missing generation_id")),
    };

    match result {
        Ok(()) => {
            let _ = supabase
                .update::<serde_json::Value>(
                    token,
                    "jobs",
                    &format!("{}&{}", eq("id", job.id), eq("status", "running")),
                    serde_json::json!({ "status": "succeeded" }),
                )
                .await;
        }
        Err(err) => {
            if generation_authorized {
                if let Some(generation_id) = job.generation_id {
                    fail_generation(supabase, token, generation_id, &err.to_string()).await;
                }
            }
            let status = if generation_authorized {
                jobs::status_after_run_failure(attempts_before_claim)
            } else {
                "failed"
            };
            let _ = supabase
                .update::<serde_json::Value>(
                    token,
                    "jobs",
                    &format!("{}&{}", eq("id", job.id), eq("status", "running")),
                    serde_json::json!({
                        "status": status,
                        "last_error": err.to_string()
                    }),
                )
                .await;
        }
    }

    Ok(())
}

async fn claim_next_job(supabase: &Supabase, token: &str) -> anyhow::Result<Option<(Job, i32)>> {
    if !CLAIM_RPC_MISSING.load(Ordering::Relaxed) {
        match supabase
            .rpc::<Vec<Job>>(
                token,
                "claim_queued_job",
                serde_json::json!({ "worker": "zyliad-worker" }),
            )
            .await
        {
            Ok(rows) => {
                let Some(job) = rows.into_iter().next() else {
                    return Ok(None);
                };
                let attempts_before_claim = job.attempts.saturating_sub(1);
                if let Err(err) = validate_claimed_job(supabase, token, &job).await {
                    fail_running_job(supabase, token, &job, &err.to_string()).await;
                    return Ok(None);
                }
                return Ok(Some((job, attempts_before_claim)));
            }
            Err(err) if claim_rpc_missing(&err) => {
                CLAIM_RPC_MISSING.store(true, Ordering::Relaxed);
                tracing::warn!(
                    "claim_queued_job RPC unavailable; claiming with a conditional REST update"
                );
            }
            Err(err) => return Err(anyhow::anyhow!(err.to_string())),
        }
    }
    claim_next_job_rest(supabase, token).await
}

fn claim_rpc_missing(err: &AppError) -> bool {
    matches!(err, AppError::NotFound(_)) || jobs::claim_rpc_unavailable(&err.to_string())
}

async fn claim_next_job_rest(
    supabase: &Supabase,
    token: &str,
) -> anyhow::Result<Option<(Job, i32)>> {
    let jobs: Vec<Job> = supabase
        .select(
            token,
            "jobs",
            &format!(
                "{}&{}&order=created_at.asc&limit=1",
                select_all(),
                eq("status", "queued")
            ),
        )
        .await
        .map_err(|e| anyhow::anyhow!(e.to_string()))?;

    let Some(job) = jobs.into_iter().next() else {
        return Ok(None);
    };

    if let Err(err) = validate_claimed_job(supabase, token, &job).await {
        fail_queued_job(supabase, token, &job, &err.to_string()).await;
        return Ok(None);
    }

    let claimed: Vec<Job> = supabase
        .update(
            token,
            "jobs",
            &format!("{}&{}", eq("id", job.id), eq("status", "queued")),
            serde_json::json!({
                "status": "running",
                "locked_at": chrono::Utc::now(),
                "locked_by": "zyliad-worker",
                "attempts": job.attempts + 1
            }),
        )
        .await
        .map_err(|e| anyhow::anyhow!(e.to_string()))?;

    let Some(claimed_job) = claimed.into_iter().next() else {
        return Ok(None);
    };

    if let Err(err) = validate_claimed_job(supabase, token, &claimed_job).await {
        fail_running_job(supabase, token, &claimed_job, &err.to_string()).await;
        return Ok(None);
    }

    Ok(Some((claimed_job, job.attempts)))
}

async fn validate_claimed_job(supabase: &Supabase, token: &str, job: &Job) -> anyhow::Result<()> {
    if !jobs::job_claim_ids_present(job.kind.as_str(), job.generation_id, job.workspace_id) {
        anyhow::bail!("invalid job kind, generation_id, or workspace_id");
    }
    let generation_id = job
        .generation_id
        .ok_or_else(|| anyhow::anyhow!("missing generation_id"))?;
    let shot_id = if job.kind == "shot.regenerate" {
        Some(jobs::shot_id_from_payload(&job.payload))
    } else {
        None
    };
    authorize_job_generation(supabase, token, job, generation_id, shot_id).await
}

async fn fail_queued_job(supabase: &Supabase, token: &str, job: &Job, message: &str) {
    let _ = supabase
        .update::<serde_json::Value>(
            token,
            "jobs",
            &format!("{}&{}", eq("id", job.id), eq("status", "queued")),
            serde_json::json!({
                "status": "failed",
                "last_error": message
            }),
        )
        .await;
}

async fn fail_running_job(supabase: &Supabase, token: &str, job: &Job, message: &str) {
    let _ = supabase
        .update::<serde_json::Value>(
            token,
            "jobs",
            &format!("{}&{}", eq("id", job.id), eq("status", "running")),
            serde_json::json!({
                "status": "failed",
                "last_error": message
            }),
        )
        .await;
}

async fn authorize_job_generation(
    supabase: &Supabase,
    token: &str,
    job: &Job,
    generation_id: impl ToString,
    shot_id: Option<&str>,
) -> anyhow::Result<()> {
    let generations: Vec<Generation> = supabase
        .select(
            token,
            "generations",
            &format!("{}&{}", select_all(), eq("id", generation_id.to_string())),
        )
        .await
        .map_err(|e| anyhow::anyhow!(e.to_string()))?;
    let generation = generations
        .into_iter()
        .next()
        .ok_or_else(|| anyhow::anyhow!("generation not found"))?;
    if !jobs::generation_belongs_to_job(generation.workspace_id, job.workspace_id) {
        anyhow::bail!("generation workspace mismatch");
    }
    if let Some(shot_id) = shot_id {
        if !jobs::storyboard_contains_shot(generation.storyboard.as_ref(), shot_id) {
            anyhow::bail!("shot_id is not on the generation storyboard");
        }
    }
    Ok(())
}
