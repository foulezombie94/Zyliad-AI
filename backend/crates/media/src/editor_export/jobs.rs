use super::models::EditorJobRow;
use super::resolve::{load_owned_generation, resolve_job_assets};
use super::storage::EditorRuntime;
use crate::edit::{render_timeline, TimelineExport, TimelineRender};
use serde::Deserialize;
use serde_json::json;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Instant;
use uuid::Uuid;
use zyliad_core::config::Config;
use zyliad_core::models::{Asset, Project};
use zyliad_core::supabase::{eq, select_all, Supabase};

const RELATION_ERROR_PREFIX: &str = "export job relation:";

#[derive(Debug, Deserialize)]
struct WorkspaceMemberRow {
    workspace_id: Uuid,
    user_id: Uuid,
}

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
    if let Err(err) = authorize_editor_export_job(supabase, service, &job).await {
        fail_claimed_export_job(supabase, service, &job, &err.to_string(), false).await?;
        return Ok(true);
    }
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
            if !cancelled {
                tracing::error!(job_id = %job.id, "editor export failed: {err:?}");
            }
            let relation_failed = is_relation_error(&message);
            let retry = !cancelled && !relation_failed && job.attempts < job.max_attempts;
            let status = if cancelled {
                "cancelled"
            } else if retry {
                "queued"
            } else {
                "failed"
            };
            let client_error = client_export_error(&message, cancelled);
            supabase
                .update::<serde_json::Value>(
                    service,
                    "editor_export_jobs",
                    &eq("id", job.id),
                    json!({
                        "status": status,
                        "error": if cancelled { serde_json::Value::Null } else { json!(client_error) },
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
    authorize_editor_export_job(supabase, token, job).await?;
    let watch_cancel = cancel.clone();
    let watch_supabase = supabase.clone();
    let watch_token = token.to_string();
    let watch_id = job.id;
    let watcher = tokio::spawn(async move {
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
    let work_root = std::env::temp_dir().join(format!("zyliad-editor-{}", job.id));
    let result = run_persisted_job_inner(
        config,
        supabase,
        runtime,
        token,
        job,
        cancel.clone(),
        pid_store,
        started,
        &work_root,
    )
    .await;
    watcher.abort();
    let _ = tokio::fs::remove_dir_all(&work_root).await;
    match result {
        Ok(value) => Ok(value),
        Err(err) => {
            let cancelled = cancel.load(Ordering::Relaxed) || err.to_string().contains("annulé");
            if cancelled {
                anyhow::bail!("Export annulé.");
            }
            tracing::error!(job_id = %job.id, "editor export failed: {err:?}");
            if is_relation_error(&err.to_string()) {
                anyhow::bail!("{}", err);
            }
            anyhow::bail!("{}", client_export_error(&err.to_string(), false));
        }
    }
}

#[allow(clippy::too_many_arguments)]
async fn run_persisted_job_inner(
    config: &Config,
    supabase: &Supabase,
    runtime: &EditorRuntime,
    token: &str,
    job: &EditorJobRow,
    cancel: Arc<AtomicBool>,
    pid_store: Arc<dyn Fn(Uuid, Option<u32>) + Send + Sync>,
    started: Instant,
    work_root: &Path,
) -> anyhow::Result<(String, Option<Uuid>, f64, i64)> {
    let timeline: TimelineExport = serde_json::from_value(job.timeline.clone())?;
    tokio::fs::create_dir_all(work_root).await?;
    let output = work_root.join("out.mp4");
    let resolved =
        resolve_job_assets(config, supabase, runtime, token, job, &timeline, work_root).await?;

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
    let duration = render_timeline(TimelineRender {
        ffmpeg: &config.ffmpeg_path,
        timeline: &timeline,
        assets: &resolved,
        output: &output,
        work: &work_root.join("work"),
        cancel: cancel.clone(),
        on_progress: progress,
    })
    .await?;

    let mut output_path = format!("{}/exports/{}.mp4", job.workspace_id, job.id);
    if let Err(err) = runtime
        .upload_file(config, supabase, token, &output_path, "video/mp4", &output)
        .await
    {
        if supabase.service_token().is_some() {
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
                    anyhow::bail!("Enregistrement de l'export impossible.");
                }
            }
            Err(err) if local_output => {
                tracing::warn!("asset insert skipped on local fallback: {err}");
            }
            Err(err) => {
                anyhow::bail!("Enregistrement de l'export impossible: {err}");
            }
        }
    }

    let elapsed = started.elapsed().as_millis() as i64;
    Ok((output_path, asset_id, duration, elapsed))
}

fn is_relation_error(message: &str) -> bool {
    message.contains(RELATION_ERROR_PREFIX)
}

fn editor_job_relations_ok(
    user_is_member: bool,
    generation_workspace: Option<Uuid>,
    project_workspace: Option<Uuid>,
    job_workspace: Uuid,
) -> bool {
    if !user_is_member {
        return false;
    }
    if generation_workspace.is_some_and(|workspace| workspace != job_workspace) {
        return false;
    }
    if project_workspace.is_some_and(|workspace| workspace != job_workspace) {
        return false;
    }
    true
}

async fn authorize_editor_export_job(
    supabase: &Supabase,
    token: &str,
    job: &EditorJobRow,
) -> anyhow::Result<()> {
    let members: Vec<WorkspaceMemberRow> = supabase
        .select(
            token,
            "workspace_members",
            &format!(
                "select=workspace_id,user_id&{}&{}",
                eq("workspace_id", job.workspace_id),
                eq("user_id", job.user_id)
            ),
        )
        .await
        .map_err(|err| anyhow::anyhow!("{RELATION_ERROR_PREFIX} {err}"))?;
    let user_is_member = members
        .iter()
        .any(|member| member.workspace_id == job.workspace_id && member.user_id == job.user_id);

    let mut generation_workspace = None;
    if let Some(generation_id) = job.generation_id {
        let generation = load_owned_generation(supabase, token, generation_id, job.workspace_id)
            .await
            .map_err(|err| anyhow::anyhow!("{RELATION_ERROR_PREFIX} {err}"))?;
        generation_workspace = Some(generation.workspace_id);
    }

    let mut project_workspace = None;
    if let Some(project_id) = job.project_id {
        let rows: Vec<Project> = supabase
            .select(
                token,
                "projects",
                &format!("{}&{}", select_all(), eq("id", project_id)),
            )
            .await
            .map_err(|err| anyhow::anyhow!("{RELATION_ERROR_PREFIX} {err}"))?;
        let project = rows
            .into_iter()
            .next()
            .ok_or_else(|| anyhow::anyhow!("{RELATION_ERROR_PREFIX} project not found"))?;
        project_workspace = Some(project.workspace_id);
    }

    if !editor_job_relations_ok(
        user_is_member,
        generation_workspace,
        project_workspace,
        job.workspace_id,
    ) {
        anyhow::bail!("{RELATION_ERROR_PREFIX} workspace, user, or generation mismatch");
    }
    Ok(())
}

async fn fail_claimed_export_job(
    supabase: &Supabase,
    token: &str,
    job: &EditorJobRow,
    message: &str,
    cancelled: bool,
) -> anyhow::Result<()> {
    let client_error = client_export_error(message, cancelled);
    supabase
        .update::<serde_json::Value>(
            token,
            "editor_export_jobs",
            &format!("{}&{}", eq("id", job.id), eq("status", "running")),
            json!({
                "status": "failed",
                "error": client_error,
                "finished_at": chrono::Utc::now(),
                "updated_at": chrono::Utc::now(),
                "locked_at": serde_json::Value::Null,
                "locked_by": serde_json::Value::Null
            }),
        )
        .await
        .map_err(|err| anyhow::anyhow!(err.to_string()))?;
    Ok(())
}

fn client_export_error(message: &str, cancelled: bool) -> &'static str {
    if cancelled || message.contains("annulé") {
        "Export annulé."
    } else if message.contains("délai dépassé") {
        "Export interrompu: délai dépassé."
    } else {
        "Export impossible."
    }
}

#[cfg(test)]
mod tests {
    use super::{editor_job_relations_ok, is_relation_error, RELATION_ERROR_PREFIX};
    use uuid::Uuid;

    #[test]
    fn export_requires_member_and_matching_generation_workspace() {
        let workspace = Uuid::from_u128(1);
        let other = Uuid::from_u128(2);
        assert!(editor_job_relations_ok(
            true,
            Some(workspace),
            Some(workspace),
            workspace
        ));
        assert!(!editor_job_relations_ok(
            false,
            Some(workspace),
            None,
            workspace
        ));
        assert!(!editor_job_relations_ok(true, Some(other), None, workspace));
        assert!(!editor_job_relations_ok(true, None, Some(other), workspace));
        assert!(editor_job_relations_ok(true, None, None, workspace));
    }

    #[test]
    fn relation_errors_are_not_retried() {
        assert!(is_relation_error(&format!(
            "{RELATION_ERROR_PREFIX} workspace mismatch"
        )));
        assert!(!is_relation_error("Export impossible."));
    }
}
