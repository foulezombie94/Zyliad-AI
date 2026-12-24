//! `zyliad-worker` loop. Requires `SUPABASE_SECRET_KEY`. Claims queued `jobs`
//! (`generation.run`, `generation.reassemble`, `shot.regenerate`), runs the
//! reconciler, and processes editor export jobs. Sleeps 15s when the key is absent.

mod jobs;
mod reconciler;

use std::time::Duration;

use tracing_subscriber::EnvFilter;
use zyliad_core::config::Config;
use zyliad_core::models::Job;
use zyliad_core::supabase::{eq, select_all, Supabase};
use zyliad_media::pipeline::{fail_generation, reassemble, regenerate_shot, run_generation};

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
        return Ok(());
    };

    supabase
        .update::<serde_json::Value>(
            token,
            "jobs",
            &eq("id", job.id),
            serde_json::json!({
                "status": "running",
                "locked_at": chrono::Utc::now(),
                "attempts": job.attempts + 1
            }),
        )
        .await
        .map_err(|e| anyhow::anyhow!(e.to_string()))?;

    let result = match (job.kind.as_str(), job.generation_id) {
        ("generation.run", Some(generation_id)) => {
            run_generation(config, supabase, token, generation_id).await
        }
        ("generation.reassemble", Some(generation_id)) => {
            reassemble(config, supabase, token, generation_id).await
        }
        ("shot.regenerate", Some(generation_id)) => {
            let shot_id = job.payload["shot_id"].as_str().unwrap_or_default();
            regenerate_shot(config, supabase, token, generation_id, shot_id).await
        }
        _ => Ok(()),
    };

    match result {
        Ok(()) => {
            let _ = supabase
                .update::<serde_json::Value>(
                    token,
                    "jobs",
                    &eq("id", job.id),
                    serde_json::json!({ "status": "succeeded" }),
                )
                .await;
        }
        Err(err) => {
            if let Some(generation_id) = job.generation_id {
                fail_generation(supabase, token, generation_id, &err.to_string()).await;
            }
            let _ = supabase
                .update::<serde_json::Value>(
                    token,
                    "jobs",
                    &eq("id", job.id),
                    serde_json::json!({
                        "status": jobs::status_after_run_failure(job.attempts),
                        "last_error": err.to_string()
                    }),
                )
                .await;
        }
    }

    Ok(())
}
