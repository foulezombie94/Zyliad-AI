use crate::editor::disk_fallback as editor_disk;
use crate::editor::jobs::{load_owned_job, reclaim_stale_jobs_for_user, spawn_disk_job};
use crate::editor::validate::{editor_write_token, validate_timeline};
use crate::routes::{auth, require_workspace_editor, workspace_for, ApiError};
use crate::state::AppState;
use axum::body::Body;
use axum::extract::{Path, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::Response;
use axum::Json;
use serde::Deserialize;
use serde_json::json;
use std::path::PathBuf;
use std::sync::atomic::Ordering;
use std::sync::Arc;
use uuid::Uuid;
use zyliad_core::error::AppError;
use zyliad_core::supabase::{eq, select_all};
use zyliad_media::edit::TimelineExport;
use zyliad_media::editor_runtime::{stage_generation_assets, EditorJobRow};

#[derive(Debug, Deserialize)]
pub struct StartExportRequest {
    pub generation_id: Option<Uuid>,
    pub project_id: Option<Uuid>,
    pub timeline: TimelineExport,
}

async fn local_export_file(state: &AppState, job_id: Uuid) -> Option<PathBuf> {
    let local = editor_disk::export_file_path(&state.config, job_id);
    editor_disk::confined_existing_file(&state.config.storage_dir, &local).await
}

async fn signed_export_url(
    state: &AppState,
    token: &str,
    job: &EditorJobRow,
    ttl: u32,
) -> Result<String, ApiError> {
    let object_key = editor_disk::export_object_key(job.workspace_id, job.id);
    state
        .editor
        .runtime
        .signed_url(&state.supabase, token, &object_key, ttl)
        .await
        .map_err(AppError::from)
        .map_err(Into::into)
}

pub async fn start_export(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<StartExportRequest>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let workspace = workspace_for(&state, &token, user.id).await?;
    require_workspace_editor(&state, &token, user.id, workspace.id).await?;
    let write_token = editor_write_token(state.supabase.service_token(), &token);
    reclaim_stale_jobs_for_user(&state, &token, user.id).await;
    if body
        .timeline
        .tracks
        .iter()
        .all(|track| track.clips.is_empty())
    {
        return Err(AppError::BadRequest("Ajoute au moins un plan.".into()).into());
    }
    validate_timeline(&body.timeline)?;
    if let Some(generation_id) = body.generation_id {
        let generations: Vec<zyliad_core::models::Generation> = state
            .supabase
            .select(
                &token,
                "generations",
                &format!("{}&{}", select_all(), eq("id", generation_id)),
            )
            .await?;
        let generation = generations
            .into_iter()
            .next()
            .ok_or_else(|| AppError::NotFound("Génération introuvable.".into()))?;
        if generation.workspace_id != workspace.id {
            return Err(AppError::Forbidden("Génération inaccessible.".into()).into());
        }
    }

    let staged = stage_generation_assets(
        &state.config,
        &state.supabase,
        state.editor.runtime.as_ref(),
        &token,
        workspace.id,
        &body.timeline,
    )
    .await
    .map_err(|err| {
        AppError::BadRequest(format!(
            "Impossible de préparer les médias de la timeline: {err}"
        ))
    })?;

    let job_id = Uuid::new_v4();
    let insert = state
        .supabase
        .insert::<EditorJobRow>(
            write_token,
            "editor_export_jobs",
            json!({
                "id": job_id,
                "user_id": user.id,
                "workspace_id": workspace.id,
                "generation_id": body.generation_id,
                "project_id": body.project_id,
                "status": "queued",
                "progress": 0,
                "timeline": body.timeline,
                "staged_sources": staged
            }),
        )
        .await;

    match insert {
        Ok(_) => Ok(Json(
            json!({ "job_id": job_id, "status": "queued", "duplicate": false }),
        )),
        Err(err) if editor_disk::missing_schema(&err.to_string()) => {
            let jobs = editor_disk::list_jobs(&state.config)
                .await
                .map_err(AppError::from)?;
            if let Some(existing) = jobs.iter().find(|job| {
                job.user_id == user.id
                    && matches!(
                        job.status.as_str(),
                        "queued" | "running" | "cancel_requested"
                    )
            }) {
                return Ok(Json(json!({
                    "job_id": existing.id,
                    "status": existing.status,
                    "duplicate": true
                })));
            }
            let job = EditorJobRow {
                id: job_id,
                user_id: user.id,
                workspace_id: workspace.id,
                generation_id: body.generation_id,
                project_id: body.project_id,
                status: "queued".into(),
                progress: 0.0,
                elapsed_ms: 0,
                error: None,
                timeline: serde_json::to_value(&body.timeline).unwrap_or(json!({})),
                staged_sources: json!(staged),
                output_path: None,
                asset_id: None,
                duration_seconds: None,
                attempts: 0,
                max_attempts: 2,
            };
            editor_disk::write_job(&state.config, &job)
                .await
                .map_err(AppError::from)?;
            spawn_disk_job(state.clone(), token, job).await;
            Ok(Json(
                json!({ "job_id": job_id, "status": "queued", "duplicate": false }),
            ))
        }
        Err(err) => {
            let message = err.to_string();
            if message.contains("editor_export_jobs_one_active_per_user")
                || message.contains("duplicate")
                || message.contains("409")
            {
                let existing: Vec<EditorJobRow> = state
                    .supabase
                    .select(
                        &token,
                        "editor_export_jobs",
                        &format!(
                            "{}&{}&status=in.(queued,running,cancel_requested)&order=created_at.desc&limit=1",
                            select_all(),
                            eq("user_id", user.id)
                        ),
                    )
                    .await?;
                if let Some(job) = existing.into_iter().next() {
                    return Ok(Json(json!({
                        "job_id": job.id,
                        "status": job.status,
                        "duplicate": true
                    })));
                }
            }
            Err(err.into())
        }
    }
}

pub async fn export_status(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    reclaim_stale_jobs_for_user(&state, &token, user.id).await;
    let mut job = load_owned_job(&state, &token, user.id, id).await?;
    if job.status == "queued" {
        let disk_job = editor_disk::job_path(&state.config, job.id).exists();
        if disk_job {
            let should_spawn = {
                let running = state.editor.local_running.lock().await;
                !running.contains_key(&job.id) && !running.values().any(|owner| *owner == user.id)
            };
            if should_spawn {
                spawn_disk_job(state.clone(), token.clone(), job.clone()).await;
            }
        }
        if let Ok(updated) = load_owned_job(&state, &token, user.id, id).await {
            job = updated;
        }
    }
    Ok(Json(json!({
        "job_id": job.id,
        "status": job.status,
        "progress": job.progress,
        "elapsed_ms": job.elapsed_ms,
        "error": job.error,
        "asset_id": job.asset_id,
        "duration_seconds": job.duration_seconds
    })))
}

pub async fn cancel_export(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let workspace = workspace_for(&state, &token, user.id).await?;
    let job = load_owned_job(&state, &token, user.id, id).await?;
    if job.workspace_id != workspace.id {
        return Err(AppError::Forbidden("Export inaccessible.".into()).into());
    }
    require_workspace_editor(&state, &token, user.id, job.workspace_id).await?;
    if matches!(job.status.as_str(), "completed" | "failed" | "cancelled") {
        return Ok(Json(json!({ "ok": true, "status": job.status })));
    }
    let flag = state.editor.cancel_flag(id);
    flag.store(true, Ordering::Relaxed);
    let next = if job.status == "queued" {
        "cancelled"
    } else {
        "cancel_requested"
    };
    let write_token = editor_write_token(state.supabase.service_token(), &token);
    if let Err(err) = state
        .supabase
        .update::<EditorJobRow>(
            write_token,
            "editor_export_jobs",
            &format!("{}&{}", eq("id", id), eq("user_id", user.id)),
            json!({
                "status": next,
                "updated_at": chrono::Utc::now()
            }),
        )
        .await
    {
        if !editor_disk::missing_schema(&err.to_string()) {
            return Err(err.into());
        }
        let mut disk = job;
        disk.status = next.into();
        editor_disk::write_job(&state.config, &disk)
            .await
            .map_err(AppError::from)?;
    }
    Ok(Json(json!({ "ok": true, "status": next })))
}

pub async fn retry_export(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let job = load_owned_job(&state, &token, user.id, id).await?;
    require_workspace_editor(&state, &token, user.id, job.workspace_id).await?;
    if job.status != "failed" {
        return Err(
            AppError::BadRequest("Seul un export en échec peut être relancé.".into()).into(),
        );
    }
    if job.attempts >= job.max_attempts {
        return Err(AppError::BadRequest("Nombre maximal de tentatives atteint.".into()).into());
    }
    let next_attempts = job.attempts + 1;
    if next_attempts > job.max_attempts {
        return Err(AppError::BadRequest("Nombre maximal de tentatives atteint.".into()).into());
    }
    let write_token = editor_write_token(state.supabase.service_token(), &token);
    let disk_job = editor_disk::job_path(&state.config, job.id).exists();
    if disk_job {
        let mut disk = job.clone();
        disk.status = "queued".into();
        disk.progress = 0.0;
        disk.error = None;
        disk.attempts = next_attempts;
        editor_disk::write_job(&state.config, &disk)
            .await
            .map_err(AppError::from)?;
        spawn_disk_job(state.clone(), token, disk).await;
        return Ok(Json(json!({ "job_id": id, "status": "queued" })));
    }
    if let Err(err) = state
        .supabase
        .update::<EditorJobRow>(
            write_token,
            "editor_export_jobs",
            &format!("{}&{}", eq("id", id), eq("user_id", user.id)),
            json!({
                "status": "queued",
                "progress": 0,
                "error": serde_json::Value::Null,
                "attempts": next_attempts,
                "finished_at": serde_json::Value::Null,
                "locked_at": serde_json::Value::Null,
                "locked_by": serde_json::Value::Null,
                "updated_at": chrono::Utc::now()
            }),
        )
        .await
    {
        if !editor_disk::missing_schema(&err.to_string()) {
            return Err(err.into());
        }
        let mut disk = job;
        disk.status = "queued".into();
        disk.progress = 0.0;
        disk.error = None;
        disk.attempts = next_attempts;
        editor_disk::write_job(&state.config, &disk)
            .await
            .map_err(AppError::from)?;
        spawn_disk_job(state.clone(), token, disk).await;
        return Ok(Json(json!({ "job_id": id, "status": "queued" })));
    }
    Ok(Json(json!({ "job_id": id, "status": "queued" })))
}

pub async fn export_url(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let workspace = workspace_for(&state, &token, user.id).await?;
    let job = load_owned_job(&state, &token, user.id, id).await?;
    if job.workspace_id != workspace.id {
        return Err(AppError::Forbidden("Export inaccessible.".into()).into());
    }
    if job.status != "completed" {
        return Err(AppError::BadRequest("Export pas encore prêt.".into()).into());
    }
    if local_export_file(&state, job.id).await.is_some() {
        return Ok(Json(
            json!({ "url": serde_json::Value::Null, "file": true }),
        ));
    }
    let url = signed_export_url(&state, &token, &job, 180).await?;
    Ok(Json(json!({ "url": url, "expires_in": 180 })))
}

pub async fn export_file(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Response, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let workspace = workspace_for(&state, &token, user.id).await?;
    let job = load_owned_job(&state, &token, user.id, id).await?;
    if job.workspace_id != workspace.id {
        return Err(AppError::Forbidden("Export inaccessible.".into()).into());
    }
    if job.status != "completed" {
        return Err(AppError::BadRequest("Export pas encore prêt.".into()).into());
    }
    if let Some(path) = local_export_file(&state, job.id).await {
        return crate::http_range_stream::stream_file(path.as_path(), "video/mp4", &headers).await;
    }
    let url = signed_export_url(&state, &token, &job, 60).await?;
    Ok(Response::builder()
        .status(StatusCode::TEMPORARY_REDIRECT)
        .header(header::LOCATION, url)
        .body(Body::empty())
        .unwrap())
}
