use super::models::EditorJobRow;
use super::resolve::{load_owned_generation, resolve_job_assets};
use super::storage::EditorRuntime;
use crate::edit::{render_timeline, TimelineExport, TimelineRender};
use serde_json::json;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Instant;
use uuid::Uuid;
use zyliad_core::config::Config;
use zyliad_core::models::Asset;
use zyliad_core::supabase::{eq, select_all, Supabase};

pub async fn process_available_jobs(
    config: &Config,
    supabase: &Supabase,
    runtime: &EditorRuntime,
    cancel_lookup: Arc<dyn Fn(Uuid) -> Arc<AtomicBool> + Send + Sync>,
    pid_store: Arc<dyn Fn(Uuid, Option<u32>) + Send + Sync>,
) -> anyhow::Result<bool> {
    let Some(service) = supabase.service_token() else {
        return Ok(false);
    };
    let claimed: Vec<EditorJobRow> = supabase
        .rpc(
            service,
            "claim_editor_export_job",
            json!({ "worker": "zyliad-editor" }),
        )
        .await
        .map_err(|err| anyhow::anyhow!(err.to_string()))?;
    let Some(job) = claimed.into_iter().next() else {
        return Ok(false);
    };
    let cancel = cancel_lookup(job.id);
    let result = run_persisted_job(
        config,
        supabase,
        runtime,
        service,
        &job,
        cancel.clone(),
        pid_store.clone(),
    )
    .await;
    pid_store(job.id, None);
    match result {
        Ok((output_path, asset_id, duration, elapsed)) => {
            supabase
                .update::<serde_json::Value>(
                    service,
                    "editor_export_jobs",
                    &eq("id", job.id),
                    json!({
                        "status": "completed",
                        "progress": 1.0,
                        "elapsed_ms": elapsed,
                        "output_path": output_path,
                        "asset_id": asset_id,
                        "duration_seconds": duration,
                        "finished_at": chrono::Utc::now(),
                        "updated_at": chrono::Utc::now(),
                        "locked_at": serde_json::Value::Null,
                        "error": serde_json::Value::Null
                    }),
                )
                .await
                .map_err(|err| anyhow::anyhow!(err.to_string()))?;
        }
        Err(err) => {
            let message = err.to_string();
            let cancelled = cancel.load(Ordering::Relaxed) || message.contains("annulé");
            let retry = !cancelled && job.attempts < job.max_attempts;
            let status = if cancelled {
                "cancelled"
            } else if retry {
                "queued"
            } else {
                "failed"
            };
            supabase
                .update::<serde_json::Value>(
                    service,
                    "editor_export_jobs",
                    &eq("id", job.id),
                    json!({
                        "status": status,
                        "error": if cancelled { serde_json::Value::Null } else { json!(message) },
                        "finished_at": if status == "queued" { serde_json::Value::Null } else { json!(chrono::Utc::now()) },
                        "updated_at": chrono::Utc::now(),
                        "locked_at": serde_json::Value::Null,
                        "locked_by": serde_json::Value::Null
                    }),
                )
                .await
                .map_err(|err| anyhow::anyhow!(err.to_string()))?;
        }
    }
    Ok(true)
}

pub async fn run_persisted_job(
    config: &Config,
    supabase: &Supabase,
    runtime: &EditorRuntime,
    token: &str,
    job: &EditorJobRow,
    cancel: Arc<AtomicBool>,
    pid_store: Arc<dyn Fn(Uuid, Option<u32>) + Send + Sync>,
) -> anyhow::Result<(String, Option<Uuid>, f64, i64)> {
    let started = Instant::now();
    if cancel.load(Ordering::Relaxed) || job.status == "cancel_requested" {
        anyhow::bail!("Export annulé.");
    }
    let watch_cancel = cancel.clone();
    let watch_supabase = supabase.clone();
    let watch_token = token.to_string();
    let watch_id = job.id;
    tokio::spawn(async move {
        loop {
            if watch_cancel.load(Ordering::Relaxed) {
                break;
            }
            tokio::time::sleep(std::time::Duration::from_millis(400)).await;
            let rows: Result<Vec<EditorJobRow>, _> = watch_supabase
                .select(
                    &watch_token,
                    "editor_export_jobs",
                    &format!("{}&{}", select_all(), eq("id", watch_id)),
                )
                .await;
            if let Ok(items) = rows {
                if items
                    .first()
                    .map(|item| item.status == "cancel_requested" || item.status == "cancelled")
                    .unwrap_or(false)
                {
                    watch_cancel.store(true, Ordering::Relaxed);
                    break;
                }
            }
        }
    });
    let timeline: TimelineExport = serde_json::from_value(job.timeline.clone())?;
    let work_root = std::env::temp_dir().join(format!("zyliad-editor-{}", job.id));
    tokio::fs::create_dir_all(&work_root).await?;
    let output = work_root.join("out.mp4");
    let resolved =
        resolve_job_assets(config, supabase, runtime, token, job, &timeline, &work_root).await?;

    let job_id = job.id;
    let supabase_progress = supabase.clone();
    let token_progress = token.to_string();
    let last_write = Arc::new(tokio::sync::Mutex::new(
        Instant::now() - std::time::Duration::from_secs(2),
    ));
    let progress = Arc::new(move |value: f32, _seconds: f64| {
        let supabase_progress = supabase_progress.clone();
        let token_progress = token_progress.clone();
        let last_write = last_write.clone();
        tokio::spawn(async move {
            let mut last = last_write.lock().await;
            if last.elapsed().as_millis() < 800 && value < 0.99 {
                return;
            }
            *last = Instant::now();
            let _ = supabase_progress
                .update::<serde_json::Value>(
                    &token_progress,
                    "editor_export_jobs",
                    &eq("id", job_id),
                    json!({
                        "progress": value,
                        "elapsed_ms": 0,
                        "updated_at": chrono::Utc::now(),
                        "locked_at": chrono::Utc::now()
                    }),
                )
                .await;
        });
    });

    let _ = pid_store;
    let render = render_timeline(TimelineRender {
        ffmpeg: &config.ffmpeg_path,
        timeline: &timeline,
        assets: &resolved,
        output: &output,
        work: &work_root.join("work"),
        cancel: cancel.clone(),
        on_progress: progress,
    })
    .await;

    let duration = match render {
        Ok(duration) => duration,
        Err(err) => {
            let _ = tokio::fs::remove_dir_all(&work_root).await;
            return Err(err);
        }
    };

    let mut output_path = format!("{}/exports/{}.mp4", job.workspace_id, job.id);
    if let Err(err) = runtime
        .upload_file(config, supabase, token, &output_path, "video/mp4", &output)
        .await
    {
        if supabase.service_token().is_some() {
            let _ = tokio::fs::remove_dir_all(&work_root).await;
            anyhow::bail!("{err}");
        }
        let local_out = config
            .storage_dir
            .join("editor-state")
            .join("exports")
            .join(format!("{}.mp4", job.id));
        if let Some(parent) = local_out.parent() {
            tokio::fs::create_dir_all(parent).await?;
        }
        tokio::fs::copy(&output, &local_out).await?;
        output_path = local_out.to_string_lossy().to_string();
    }

    let mut asset_id = None;
    if let Some(generation_id) = job.generation_id {
        let generation =
            load_owned_generation(supabase, token, generation_id, job.workspace_id).await?;
        let local_output = PathBuf::from(&output_path).exists();
        match supabase
            .insert::<Asset>(
                token,
                "assets",
                json!({
                    "workspace_id": generation.workspace_id,
                    "project_id": generation.project_id,
                    "generation_id": generation.id,
                    "kind": "export",
                    "role": "edit",
                    "storage_provider": if local_output { "local" } else { "supabase" },
                    "storage_key": output_path,
                    "mime_type": "video/mp4",
                    "duration_ms": (duration * 1000.0).round() as i32
                }),
            )
            .await
        {
            Ok(rows) => {
                asset_id = rows.into_iter().next().map(|asset| asset.id);
                if asset_id.is_none() && !local_output {
                    let _ = tokio::fs::remove_dir_all(&work_root).await;
                    anyhow::bail!("Enregistrement de l'export impossible.");
                }
            }
            Err(err) if local_output => {
                tracing::warn!("asset insert skipped on local fallback: {err}");
            }
            Err(err) => {
                let _ = tokio::fs::remove_dir_all(&work_root).await;
                anyhow::bail!("Enregistrement de l'export impossible: {err}");
            }
        }
    }

    let elapsed = started.elapsed().as_millis() as i64;
    let _ = tokio::fs::remove_dir_all(&work_root).await;
    Ok((output_path, asset_id, duration, elapsed))
}
