//! HTTP router for `zyliad-api`: health, account, projects, generations, Ask,
//! characters, series, assets, webhooks, and editor routes.
//! Auth is `Authorization: Bearer` via [`auth`]. With `SUPABASE_SECRET_KEY`,
//! generation work is enqueued on `jobs`; otherwise [`spawn_or_defer`] runs it
//! in this process.

use std::path::{Path as FsPath, PathBuf};
use std::sync::Arc;

use axum::body::Bytes;
use axum::extract::{Path, Query, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::{delete, get, patch, post};
use axum::{Json, Router};
use base64::Engine;
use serde_json::json;
use uuid::Uuid;
use zyliad_core::credits::{current_balance, refund_reservation, reserve};
use zyliad_core::error::AppError;
use zyliad_core::models::{
    Asset, CreateProjectRequest, CreditEntry, Generation, MeResponse, Notification,
    PatchProjectRequest, PatchShotRequest, Profile, Project, ProviderJob, StoryPreviewRequest,
    Workspace,
};
use zyliad_core::moderation::validate_prompt;
use zyliad_core::supabase::{eq, order_desc, select_all};
use zyliad_media::editor_runtime::sniff_media;
use zyliad_media::pipeline::{
    cancel_generation, fail_generation, reassemble, regenerate_shot as run_regenerate_shot,
    run_generation,
};
use zyliad_media::storage::LocalStorage;
use zyliad_providers::video::is_server_issued_job_id;
use zyliad_providers::ProviderRegistry;

use crate::playback_tickets::storage_key_is_safe;
use crate::sse::{generation_events, generation_events_ticket};
use crate::state::AppState;

const GENERATION_CREDIT_COST: f64 = 24.0;

pub fn router(state: Arc<AppState>) -> Router {
    Router::new()
        .route("/health", get(|| async { "ok" }))
        .route("/v1/me", get(me))
        .route("/v1/projects", get(list_projects).post(create_project))
        .route(
            "/v1/projects/{id}",
            get(get_project).patch(patch_project).delete(delete_project),
        )
        .route("/v1/projects/{id}/generate", post(generate))
        .route("/v1/projects/{id}/generations", get(list_generations))
        .route("/v1/generations/{id}", get(get_generation))
        .route("/v1/generations/{id}/events", get(generation_events))
        .route(
            "/v1/generations/{id}/events-ticket",
            get(generation_events_ticket),
        )
        .route("/v1/generations/{id}/assets", get(list_generation_assets))
        .route("/v1/generations/{id}/cancel", post(cancel))
        .route(
            "/v1/generations/{id}/reassemble",
            post(reassemble_generation),
        )
        .route("/v1/generations/{id}/edit", post(edit_generation))
        .route(
            "/v1/generations/{id}/shots/{shot_id}/regenerate",
            post(regenerate_shot),
        )
        .route("/v1/generations/{id}/shots/{shot_id}", patch(patch_shot))
        .route("/v1/story/preview", post(preview_story))
        .route("/v1/ask", post(crate::ask::ask))
        .route(
            "/v1/characters",
            get(crate::characters::list_characters).post(crate::characters::create_character),
        )
        .route(
            "/v1/characters/{id}",
            patch(crate::characters::patch_character).delete(crate::characters::delete_character),
        )
        .route(
            "/v1/characters/{id}/portrait",
            post(crate::characters::regenerate_portrait),
        )
        .route(
            "/v1/series",
            get(crate::series::list_series).post(crate::series::create_series),
        )
        .route(
            "/v1/series/{id}",
            get(crate::series::get_series).patch(crate::series::patch_series),
        )
        .route(
            "/v1/series/{id}/characters",
            post(crate::series::attach_character),
        )
        .route(
            "/v1/series/{id}/characters/{character_id}",
            delete(crate::series::detach_character),
        )
        .route(
            "/v1/series/{id}/episodes",
            post(crate::series::create_episode),
        )
        .route(
            "/v1/series/{id}/episodes/{episode_id}",
            get(crate::series::get_episode).patch(crate::series::patch_episode),
        )
        .route(
            "/v1/series/{id}/episodes/{episode_id}/preview",
            post(crate::series::preview_episode),
        )
        .route(
            "/v1/series/{id}/episodes/{episode_id}/generate",
            post(crate::series::generate_episode),
        )
        .route("/v1/series/{id}/ideas", post(crate::series::episode_ideas))
        .route("/v1/series/{id}/memory", patch(crate::series::patch_memory))
        .route("/v1/credits", get(list_credits))
        .route("/v1/notifications", get(list_notifications))
        .route("/v1/notifications/{id}/read", post(read_notification))
        .route("/v1/assets/{id}/file", get(asset_file))
        .route("/v1/assets/{id}/playback", get(asset_playback))
        .route("/v1/webhooks/{provider}", post(webhook))
        .route("/v1/editor/uploads", post(crate::editor::upload_media))
        .route(
            "/v1/editor/uploads/{id}/url",
            get(crate::editor::upload_url),
        )
        .route(
            "/v1/editor/uploads/{id}/file",
            get(crate::editor::upload_file),
        )
        .route("/v1/editor/docs/{key}", get(crate::editor::load_document))
        .route("/v1/editor/docs", post(crate::editor::save_document))
        .route("/v1/editor/exports", post(crate::editor::start_export))
        .route("/v1/editor/exports/{id}", get(crate::editor::export_status))
        .route(
            "/v1/editor/exports/{id}/cancel",
            post(crate::editor::cancel_export),
        )
        .route(
            "/v1/editor/exports/{id}/retry",
            post(crate::editor::retry_export),
        )
        .route(
            "/v1/editor/exports/{id}/url",
            get(crate::editor::export_url),
        )
        .route(
            "/v1/editor/exports/{id}/file",
            get(crate::editor::export_file),
        )
        .with_state(state)
}

async fn me(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<MeResponse>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let profiles: Vec<Profile> = state
        .supabase
        .select(
            &token,
            "profiles",
            &format!("{}&{}", select_all(), eq("id", user.id)),
        )
        .await?;
    let workspace = workspace_for(&state, &token, user.id).await?;
    let credits = current_balance(&state.supabase, &token, workspace.id).await?;
    Ok(Json(MeResponse {
        user_id: user.id,
        email: user.email,
        display_name: profiles.into_iter().next().and_then(|p| p.display_name),
        workspace_id: workspace.id,
        credits,
    }))
}

async fn list_projects(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Vec<Project>>, ApiError> {
    let (token, _) = auth(&state, &headers).await?;
    let rows = state
        .supabase
        .select(
            &token,
            "projects",
            &format!("{}&{}", select_all(), order_desc("updated_at")),
        )
        .await?;
    Ok(Json(rows))
}

async fn create_project(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<CreateProjectRequest>,
) -> Result<Json<Project>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let raw_prompt = validate_prompt(&body.prompt)?;
    let prompt = crate::theme::apply_theme(&raw_prompt, body.theme.as_deref());
    let duration_seconds = bound_duration_seconds(body.duration_seconds.unwrap_or(30))?;
    let workspace = workspace_for(&state, &token, user.id).await?;
    let rows: Vec<Project> = state
        .supabase
        .insert(
            &token,
            "projects",
            json!({
                "workspace_id": workspace.id,
                "created_by": user.id,
                "title": body.title.unwrap_or_else(|| raw_prompt.chars().take(48).collect()),
                "prompt": prompt,
                "format": body.format.unwrap_or_else(|| "vertical".into()),
                "duration_seconds": duration_seconds,
                "status": "draft"
            }),
        )
        .await?;
    rows.into_iter()
        .next()
        .map(Json)
        .ok_or_else(|| AppError::Other(anyhow::anyhow!("project insert failed")).into())
}

async fn get_project(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<Project>, ApiError> {
    let (token, _) = auth(&state, &headers).await?;
    let rows: Vec<Project> = state
        .supabase
        .select(
            &token,
            "projects",
            &format!("{}&{}", select_all(), eq("id", id)),
        )
        .await?;
    rows.into_iter()
        .next()
        .map(Json)
        .ok_or_else(|| AppError::NotFound("Projet introuvable".into()).into())
}

async fn patch_project(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(body): Json<PatchProjectRequest>,
) -> Result<Json<Project>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let current = load_project_row(&state, &token, id).await?;
    require_workspace_editor(&state, &token, user.id, current.workspace_id).await?;
    let title = body
        .title
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| AppError::BadRequest("Le nom du projet est requis.".into()))?;
    if title.chars().count() > 80 {
        return Err(AppError::BadRequest("Le nom du projet est trop long.".into()).into());
    }
    let rows: Vec<Project> = state
        .supabase
        .update(
            &token,
            "projects",
            &eq("id", id),
            json!({
                "title": title,
                "updated_at": chrono::Utc::now()
            }),
        )
        .await?;
    rows.into_iter()
        .next()
        .map(Json)
        .ok_or_else(|| AppError::NotFound("Projet introuvable".into()).into())
}

async fn delete_project(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let current = load_project_row(&state, &token, id).await?;
    require_workspace_editor(&state, &token, user.id, current.workspace_id).await?;
    let writer = write_token(&state, &token);
    let _: Vec<Project> = state
        .supabase
        .delete(writer, "projects", &eq("id", id))
        .await?;
    Ok(Json(json!({ "ok": true })))
}

async fn load_project_row(
    state: &AppState,
    token: &str,
    id: Uuid,
) -> Result<Project, ApiError> {
    let rows: Vec<Project> = state
        .supabase
        .select(
            token,
            "projects",
            &format!("{}&{}", select_all(), eq("id", id)),
        )
        .await?;
    rows.into_iter()
        .next()
        .ok_or_else(|| AppError::NotFound("Projet introuvable".into()).into())
}

#[derive(Debug, Default, serde::Deserialize)]
struct GenerateRequest {
    image_model: Option<String>,
    video_model: Option<String>,
    music: Option<bool>,
    music_base64: Option<String>,
    music_mime: Option<String>,
}

fn normalize_image_model(model: Option<&str>) -> &'static str {
    match model.unwrap_or("nano-banana") {
        "nano-banana-pro" => "nano-banana-pro",
        "seedream" => "seedream",
        "gpt-image" => "gpt-image",
        "wan-2-7" => "wan-2-7",
        _ => "nano-banana",
    }
}

fn decode_music(raw: &str) -> Result<Vec<u8>, AppError> {
    let payload = raw.split(',').next_back().unwrap_or(raw).trim();
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(payload)
        .map_err(|_| AppError::BadRequest("Musique illisible.".into()))?;
    if bytes.is_empty() {
        return Err(AppError::BadRequest("Fichier musique vide.".into()));
    }
    if bytes.len() > 15 * 1024 * 1024 {
        return Err(AppError::BadRequest("La musique dépasse 15 Mo.".into()));
    }
    sniff_music(&bytes)?;
    Ok(bytes)
}

fn sniff_music(bytes: &[u8]) -> Result<&'static str, AppError> {
    match sniff_media(bytes) {
        Some(("audio", ext @ ("mp3" | "wav" | "m4a" | "aac" | "ogg"))) => Ok(ext),
        _ => Err(AppError::BadRequest(
            "Formats acceptés : MP3, WAV, M4A, AAC, OGG.".into(),
        )),
    }
}

fn music_extension(mime: Option<&str>) -> Result<&'static str, AppError> {
    match mime.unwrap_or("") {
        "audio/mpeg" | "audio/mp3" => Ok("mp3"),
        "audio/wav" | "audio/x-wav" | "audio/wave" => Ok("wav"),
        "audio/mp4" | "audio/x-m4a" => Ok("m4a"),
        "audio/aac" | "audio/x-aac" => Ok("aac"),
        "audio/ogg" => Ok("ogg"),
        _ => Err(AppError::BadRequest(
            "Formats acceptés : MP3, WAV, M4A, AAC, OGG.".into(),
        )),
    }
}

fn ffprobe_path(ffmpeg: &str) -> String {
    if let Some(stripped) = ffmpeg.strip_suffix("ffmpeg.exe") {
        format!("{stripped}ffprobe.exe")
    } else if let Some(stripped) = ffmpeg.strip_suffix("ffmpeg") {
        format!("{stripped}ffprobe")
    } else {
        "ffprobe".into()
    }
}

async fn music_duration_seconds(ffprobe: &str, path: &std::path::Path) -> Result<f64, AppError> {
    let output = tokio::process::Command::new(ffprobe)
        .args([
            "-v",
            "error",
            "-protocol_whitelist",
            "file",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            path.to_str().unwrap_or_default(),
        ])
        .kill_on_drop(true)
        .output();
    let output = tokio::time::timeout(std::time::Duration::from_secs(8), output)
        .await
        .map_err(|_| AppError::BadRequest("Lecture de la durée musicale trop longue.".into()))?
        .map_err(|_| AppError::BadRequest("Impossible de lire la durée de la musique.".into()))?;
    if !output.status.success() {
        return Err(AppError::BadRequest(
            "Impossible de lire la durée de la musique.".into(),
        ));
    }
    let text = String::from_utf8_lossy(&output.stdout);
    text.trim()
        .parse::<f64>()
        .map_err(|_| AppError::BadRequest("Impossible de lire la durée de la musique.".into()))
}

fn normalize_video_model(model: Option<&str>) -> &'static str {
    match model.unwrap_or("veo-31-fast") {
        "grok-imagine" => "grok-imagine",
        "grok-imagine-15" => "grok-imagine-15",
        "veo-31-lite" => "veo-31-lite",
        "veo-31-quality" => "veo-31-quality",
        "seedance-2" => "seedance-2",
        "seedance-2-fast" => "seedance-2-fast",
        "seedance-2-mini" => "seedance-2-mini",
        "happyhorse-11" => "happyhorse-11",
        _ => "veo-31-fast",
    }
}

async fn generate(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    body: Option<Json<GenerateRequest>>,
) -> Result<Json<Generation>, ApiError> {
    let settings = body.map(|Json(value)| value).unwrap_or_default();
    let (token, user) = auth(&state, &headers).await?;
    let projects: Vec<Project> = state
        .supabase
        .select(
            &token,
            "projects",
            &format!("{}&{}", select_all(), eq("id", id)),
        )
        .await?;
    let project = projects
        .into_iter()
        .next()
        .ok_or_else(|| AppError::NotFound("Projet introuvable".into()))?;
    let (without_series, _) = zyliad_story::split_series_context(&project.prompt);
    let (clean_prompt, _) = zyliad_story::split_theme_prompt(&without_series);
    validate_prompt(&clean_prompt)?;
    bound_duration_seconds(project.duration_seconds)?;

    let workspace = workspace_for(&state, &token, user.id).await?;
    if project.workspace_id != workspace.id {
        return Err(AppError::Forbidden("Projet inaccessible.".into()).into());
    }
    require_workspace_editor(&state, &token, user.id, project.workspace_id).await?;
    if !state.tickets.allow_media_job(user.id).await {
        return Err(
            AppError::Conflict("Trop de générations. Réessaie dans une minute.".into()).into(),
        );
    }
    let service = write_token(&state, &token);

    let rows: Vec<Generation> = state
        .supabase
        .insert(
            service,
            "generations",
            json!({
                "project_id": project.id,
                "workspace_id": project.workspace_id,
                "created_by": user.id,
                "status": "queued",
                "current_step": "En file d'attente",
                "progress_completed": 0,
                "progress_total": 12,
                "prompt": project.prompt,
                "estimated_credits": GENERATION_CREDIT_COST,
                "reserved_credits": 0,
                "production_plan": {
                    "image_model": normalize_image_model(settings.image_model.as_deref()),
                    "video_model": normalize_video_model(settings.video_model.as_deref()),
                    "subtitles": true,
                    "music": settings.music.unwrap_or(true)
                }
            }),
        )
        .await?;
    let mut generation = rows
        .into_iter()
        .next()
        .ok_or_else(|| AppError::Other(anyhow::anyhow!("generation insert failed")))?;

    if let Err(err) = reserve(
        &state.supabase,
        service,
        project.workspace_id,
        generation.id,
        GENERATION_CREDIT_COST,
    )
    .await
    {
        let _ = fail_generation(
            &state.supabase,
            service,
            generation.id,
            "Réservation de crédits impossible.",
        )
        .await;
        return Err(err.into());
    }

    match state
        .supabase
        .update::<Generation>(
            service,
            "generations",
            &eq("id", generation.id),
            json!({ "reserved_credits": GENERATION_CREDIT_COST }),
        )
        .await
    {
        Ok(rows) => {
            if let Some(row) = rows.into_iter().next() {
                generation = row;
            } else {
                generation.reserved_credits = Some(GENERATION_CREDIT_COST);
            }
        }
        Err(err) => {
            let _ = refund_reservation(
                &state.supabase,
                service,
                project.workspace_id,
                generation.id,
                GENERATION_CREDIT_COST,
            )
            .await;
            let _ = fail_generation(
                &state.supabase,
                service,
                generation.id,
                "Réservation de crédits impossible.",
            )
            .await;
            return Err(err.into());
        }
    }

    if let Ok(rows) = state
        .supabase
        .select::<Generation>(
            service,
            "generations",
            &format!("{}&{}", select_all(), eq("id", generation.id)),
        )
        .await
    {
        if let Some(latest) = rows.into_iter().next() {
            generation = latest;
            if matches!(generation.status.as_str(), "cancelled" | "failed") {
                let _ = refund_reservation(
                    &state.supabase,
                    service,
                    project.workspace_id,
                    generation.id,
                    GENERATION_CREDIT_COST,
                )
                .await;
                return Ok(Json(generation));
            }
        }
    }

    if let Some(raw) = settings
        .music_base64
        .as_deref()
        .filter(|value| !value.trim().is_empty())
    {
        let music_result = async {
            let bytes = decode_music(raw)?;
            music_extension(settings.music_mime.as_deref())?;
            let ext = sniff_music(&bytes)?;
            let key = format!(
                "{}/{}/music/custom.{ext}",
                project.workspace_id, generation.id
            );
            let storage = LocalStorage::new(&state.config).map_err(AppError::from)?;
            let path = storage.ensure_parent(&key).map_err(AppError::from)?;
            tokio::fs::write(&path, bytes)
                .await
                .map_err(|err| AppError::Other(err.into()))?;
            let duration =
                music_duration_seconds(&ffprobe_path(&state.config.ffmpeg_path), &path).await?;
            if duration > 600.0 {
                let _ = tokio::fs::remove_file(&path).await;
                return Err(AppError::BadRequest(
                    "La musique dépasse 10 minutes.".into(),
                ));
            }
            Ok::<_, AppError>((key, path))
        }
        .await;
        let (key, _) = match music_result {
            Ok(value) => value,
            Err(err) => {
                let _ = refund_reservation(
                    &state.supabase,
                    service,
                    project.workspace_id,
                    generation.id,
                    GENERATION_CREDIT_COST,
                )
                .await;
                let _ =
                    fail_generation(&state.supabase, service, generation.id, "Musique invalide.")
                        .await;
                return Err(err.into());
            }
        };
        let mut plan = generation
            .production_plan
            .clone()
            .unwrap_or_else(|| json!({}));
        plan["music"] = json!(true);
        plan["music_path"] = json!(key);
        let updated: Vec<Generation> = state
            .supabase
            .update(
                service,
                "generations",
                &eq("id", generation.id),
                json!({ "production_plan": plan }),
            )
            .await?;
        if let Some(row) = updated.into_iter().next() {
            generation = row;
        }
    }

    let _ = state
        .supabase
        .update::<serde_json::Value>(
            &token,
            "projects",
            &eq("id", project.id),
            json!({ "status": "generating" }),
        )
        .await;

    enqueue_job(
        &state,
        service,
        generation.id,
        project.workspace_id,
        "generation.run",
        json!({ "generation_id": generation.id }),
        format!("generation-{}", generation.id),
    )
    .await;

    spawn_or_defer(&state, token.clone(), generation.id, JobKind::Run);
    Ok(Json(generation))
}

async fn list_generations(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<Vec<Generation>>, ApiError> {
    let (token, _) = auth(&state, &headers).await?;
    let rows = state
        .supabase
        .select(
            &token,
            "generations",
            &format!(
                "{}&{}&{}",
                select_all(),
                eq("project_id", id),
                order_desc("created_at")
            ),
        )
        .await?;
    Ok(Json(rows))
}

async fn get_generation(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<Generation>, ApiError> {
    let (token, _) = auth(&state, &headers).await?;
    Ok(Json(load_generation(&state, &token, id).await?))
}

async fn list_generation_assets(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<Vec<Asset>>, ApiError> {
    let (token, _) = auth(&state, &headers).await?;
    let rows = state
        .supabase
        .select(
            &token,
            "assets",
            &format!(
                "{}&{}&{}",
                select_all(),
                eq("generation_id", id),
                order_desc("created_at")
            ),
        )
        .await?;
    Ok(Json(rows))
}

async fn regenerate_shot(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((id, shot_id)): Path<(Uuid, String)>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let generation = load_generation(&state, &token, id).await?;
    require_workspace_editor(&state, &token, user.id, generation.workspace_id).await?;
    reject_if_generation_running(&generation)?;
    if !state.tickets.allow_media_job(user.id).await {
        return Err(
            AppError::Conflict("Trop de régénérations. Réessaie dans une minute.".into()).into(),
        );
    }
    let service = write_token(&state, &token);
    let _ = state
        .supabase
        .update::<serde_json::Value>(
            service,
            "generations",
            &eq("id", generation.id),
            json!({
                "status": "generating_video",
                "current_step": format!("Régénération du plan {shot_id}")
            }),
        )
        .await;
    enqueue_job(
        &state,
        service,
        generation.id,
        generation.workspace_id,
        "shot.regenerate",
        json!({ "shot_id": shot_id }),
        format!(
            "regen-{}-{}-{}",
            generation.id,
            shot_id,
            chrono::Utc::now().timestamp()
        ),
    )
    .await;
    spawn_or_defer(
        &state,
        token,
        generation.id,
        JobKind::Regenerate(shot_id.clone()),
    );
    Ok(Json(json!({ "ok": true, "shot_id": shot_id })))
}

async fn patch_shot(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((id, shot_id)): Path<(Uuid, String)>,
    Json(body): Json<PatchShotRequest>,
) -> Result<Json<Generation>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let mut generation = load_generation(&state, &token, id).await?;
    require_workspace_editor(&state, &token, user.id, generation.workspace_id).await?;
    let service = write_token(&state, &token);
    let mut board = generation
        .storyboard
        .clone()
        .ok_or_else(|| AppError::BadRequest("Storyboard indisponible.".into()))?;
    if let Some(shots) = board.get_mut("shots").and_then(|v| v.as_array_mut()) {
        if let Some(shot) = shots.iter_mut().find(|shot| shot["id"] == shot_id) {
            if let Some(dialogue) = body.dialogue {
                if dialogue.chars().count() > 2000 {
                    return Err(AppError::BadRequest(
                        "Le dialogue dépasse la limite de 2000 caractères.".into(),
                    )
                    .into());
                }
                shot["dialogue"] = json!(dialogue);
            }
            if let Some(action) = body.action {
                shot["action"] = json!(action);
            }
        }
    }
    let rows: Vec<Generation> = state
        .supabase
        .update(
            service,
            "generations",
            &eq("id", id),
            json!({ "storyboard": board }),
        )
        .await?;
    generation = rows
        .into_iter()
        .next()
        .ok_or_else(|| AppError::NotFound("Génération introuvable".into()))?;
    Ok(Json(generation))
}

async fn reassemble_generation(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let generation = load_generation(&state, &token, id).await?;
    require_workspace_editor(&state, &token, user.id, generation.workspace_id).await?;
    reject_if_generation_running(&generation)?;
    if !state.tickets.allow_media_job(user.id).await {
        return Err(
            AppError::Conflict("Trop de régénérations. Réessaie dans une minute.".into()).into(),
        );
    }
    let service = write_token(&state, &token);
    let _ = state
        .supabase
        .update::<serde_json::Value>(
            service,
            "generations",
            &eq("id", generation.id),
            json!({
                "status": "assembling",
                "current_step": "Réassemblage"
            }),
        )
        .await;
    enqueue_job(
        &state,
        service,
        generation.id,
        generation.workspace_id,
        "generation.reassemble",
        json!({ "generation_id": generation.id }),
        format!(
            "reassemble-{}-{}",
            generation.id,
            chrono::Utc::now().timestamp()
        ),
    )
    .await;
    spawn_or_defer(&state, token, generation.id, JobKind::Reassemble);
    Ok(Json(json!({ "ok": true })))
}

#[derive(Debug, serde::Deserialize)]
struct EditClipRequest {
    shot_id: String,
    in_point: f64,
    out_point: f64,
    dialogue: Option<String>,
}

#[derive(Debug, serde::Deserialize)]
struct EditRequest {
    clips: Vec<EditClipRequest>,
    voice_volume: Option<f32>,
    music_volume: Option<f32>,
    voice_muted: Option<bool>,
    music_muted: Option<bool>,
    subtitles: Option<bool>,
}

async fn edit_generation(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(body): Json<EditRequest>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let generation = load_generation(&state, &token, id).await?;
    require_workspace_editor(&state, &token, user.id, generation.workspace_id).await?;
    let service = write_token(&state, &token).to_string();
    if body.clips.is_empty() {
        return Err(AppError::BadRequest("Ajoute au moins un plan.".into()).into());
    }
    if body.clips.len() > 40 {
        return Err(AppError::BadRequest("Trop de plans dans le montage.".into()).into());
    }

    let assets: Vec<Asset> = state
        .supabase
        .select(
            &token,
            "assets",
            &format!("{}&{}", select_all(), eq("generation_id", id)),
        )
        .await?;
    let storage = LocalStorage::new(&state.config).map_err(AppError::from)?;
    let mut clips = Vec::new();
    for clip in &body.clips {
        if clip.out_point - clip.in_point < 0.1 || clip.in_point < 0.0 {
            return Err(AppError::BadRequest("Coupe invalide.".into()).into());
        }
        let video = assets
            .iter()
            .find(|asset| {
                asset.kind == "video" && asset.shot_id.as_deref() == Some(clip.shot_id.as_str())
            })
            .ok_or_else(|| AppError::BadRequest(format!("Plan {} introuvable.", clip.shot_id)))?;
        let voice = assets.iter().find(|asset| {
            asset.kind == "audio" && asset.shot_id.as_deref() == Some(clip.shot_id.as_str())
        });
        clips.push(zyliad_media::edit::EditClip {
            video_path: confined_storage_path(&state.config.storage_dir, &video.storage_key)
                .await?,
            voice_path: match voice {
                Some(asset) => Some(
                    confined_storage_path(&state.config.storage_dir, &asset.storage_key).await?,
                ),
                None => None,
            },
            in_point: clip.in_point,
            out_point: clip.out_point,
            dialogue: clip.dialogue.clone().unwrap_or_default(),
        });
    }

    let music_path = allowed_generation_music_path(
        &state.config.storage_dir,
        generation.workspace_id,
        generation.id,
        generation
            .production_plan
            .as_ref()
            .and_then(|plan| plan.get("music_path"))
            .and_then(|value| value.as_str()),
    )
    .await;

    let export_id = Uuid::new_v4();
    let export_key = format!(
        "{}/{}/edits/{export_id}.mp4",
        generation.workspace_id, generation.id
    );
    let export_path = storage.ensure_parent(&export_key).map_err(AppError::from)?;
    let voice_volume = body.voice_volume.unwrap_or(1.0);
    let music_volume = body.music_volume.unwrap_or(0.22);
    let music_muted = body.music_muted.unwrap_or(false);
    let voice_muted = body.voice_muted.unwrap_or(false);
    let subtitles = body.subtitles.unwrap_or(true);
    let ffmpeg = state.config.ffmpeg_path.clone();
    let storage_provider = storage.provider_name().to_string();
    let bg_state = state.clone();
    let bg_token = service.clone();
    let bg_generation = generation.clone();
    let bg_export_key = export_key.clone();
    let bg_user_id = user.id;

    if !state.tickets.allow_edit(user.id).await {
        return Err(
            AppError::Conflict("Trop de montages. Réessaie dans une minute.".into()).into(),
        );
    }
    if !state.tickets.try_begin_edit(user.id).await {
        return Err(
            AppError::Conflict("Trop de montages en cours. Réessaie plus tard.".into()).into(),
        );
    }

    tokio::spawn(async move {
        let duration = match zyliad_media::edit::render_edit(zyliad_media::edit::EditRender {
            ffmpeg: &ffmpeg,
            clips: &clips,
            output: &export_path,
            voice_volume,
            music_volume,
            music_muted,
            voice_muted,
            music_path: music_path.as_deref(),
            subtitles,
        })
        .await
        {
            Ok(duration) => duration,
            Err(err) => {
                tracing::error!("edit render failed: {err:?}");
                bg_state.tickets.end_edit(bg_user_id).await;
                return;
            }
        };

        let inserted = bg_state
            .supabase
            .insert::<Asset>(
                &bg_token,
                "assets",
                json!({
                    "workspace_id": bg_generation.workspace_id,
                    "project_id": bg_generation.project_id,
                    "generation_id": bg_generation.id,
                    "kind": "export",
                    "role": "edit",
                    "storage_provider": storage_provider,
                    "storage_key": bg_export_key,
                    "mime_type": "video/mp4",
                    "duration_ms": (duration * 1000.0).round() as i32
                }),
            )
            .await;
        if let Err(err) = inserted {
            tracing::error!("edit asset insert failed: {err:?}");
        }
        bg_state.tickets.end_edit(bg_user_id).await;
    });

    Ok(Json(json!({
        "ok": true,
        "status": "running",
        "editing": true,
        "generation": generation
    })))
}

async fn cancel(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let generation = load_generation(&state, &token, id).await?;
    require_workspace_editor(&state, &token, user.id, generation.workspace_id).await?;
    let service = write_token(&state, &token);
    cancel_generation(&state.supabase, service, id)
        .await
        .map_err(AppError::Other)?;
    Ok(Json(json!({ "ok": true, "status": "cancelled" })))
}

async fn preview_story(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<StoryPreviewRequest>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let _workspace = workspace_for(&state, &token, user.id).await?;
    if !state.tickets.allow_preview(user.id).await {
        return Err(AppError::Conflict(
            "Trop de prévisualisations. Réessaie dans une minute.".into(),
        )
        .into());
    }
    let prompt = validate_prompt(&body.prompt)?;
    let duration_seconds = bound_duration_seconds(body.duration_seconds.unwrap_or(30))?;
    let providers = ProviderRegistry::from_config(&state.config);
    let package = zyliad_story::build_package_with_theme(
        &prompt,
        body.format.as_deref().unwrap_or("vertical"),
        duration_seconds,
        providers.llm.as_ref(),
        body.theme.as_deref(),
    )
    .await
    .map_err(AppError::Other)?;
    Ok(Json(json!(package)))
}

async fn list_credits(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Vec<CreditEntry>>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let workspace = workspace_for(&state, &token, user.id).await?;
    let rows = state
        .supabase
        .select(
            &token,
            "credit_ledger",
            &format!(
                "{}&{}&{}",
                select_all(),
                eq("workspace_id", workspace.id),
                order_desc("created_at")
            ),
        )
        .await?;
    Ok(Json(rows))
}

async fn list_notifications(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Vec<Notification>>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let rows = state
        .supabase
        .select(
            &token,
            "notifications",
            &format!(
                "{}&{}&{}",
                select_all(),
                eq("user_id", user.id),
                order_desc("created_at")
            ),
        )
        .await?;
    Ok(Json(rows))
}

async fn read_notification(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let _ = state
        .supabase
        .update::<serde_json::Value>(
            &token,
            "notifications",
            &format!("{}&{}", eq("id", id), eq("user_id", user.id)),
            json!({ "read_at": chrono::Utc::now() }),
        )
        .await?;
    Ok(Json(json!({ "ok": true })))
}

#[derive(serde::Deserialize)]
struct FileQuery {
    access_token: Option<String>,
    ticket: Option<String>,
    #[allow(dead_code)]
    w: Option<u32>,
}

async fn asset_playback(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let rows: Vec<Asset> = state
        .supabase
        .select(
            &token,
            "assets",
            &format!("{}&{}", select_all(), eq("id", id)),
        )
        .await?;
    let asset = rows
        .into_iter()
        .next()
        .ok_or_else(|| AppError::NotFound("Asset introuvable".into()))?;
    let workspace = workspace_for(&state, &token, user.id).await?;
    if asset.workspace_id != workspace.id {
        return Err(AppError::Forbidden("Asset inaccessible.".into()).into());
    }
    let _ = confined_storage_path(&state.config.storage_dir, &asset.storage_key).await?;
    let mime = asset
        .mime_type
        .clone()
        .unwrap_or_else(|| "application/octet-stream".into());
    let ticket = state
        .tickets
        .issue(
            asset.id,
            user.id,
            asset.workspace_id,
            asset.storage_key,
            mime,
        )
        .await;
    if ticket.is_empty() {
        return Err(AppError::Forbidden("Asset inaccessible.".into()).into());
    }
    Ok(Json(json!({
        "url": format!("/v1/assets/{}/file?ticket={ticket}", asset.id),
        "expires_in": 180
    })))
}

async fn asset_file(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<FileQuery>,
    Path(id): Path<Uuid>,
) -> Result<Response, ApiError> {
    if query.access_token.is_some() {
        return Err(
            AppError::Unauthorized("Les JWT ne sont pas acceptés en query string.".into()).into(),
        );
    }
    if let Some(ticket) = query.ticket.as_deref() {
        let ticket = state
            .tickets
            .redeem(ticket, id)
            .await
            .ok_or_else(|| AppError::Unauthorized("Ticket de lecture invalide.".into()))?;
        let path = confined_storage_path(&state.config.storage_dir, &ticket.storage_key).await?;
        return crate::http_range_stream::stream_file(&path, &ticket.mime, &headers).await;
    }
    let (token, user) = auth(&state, &headers).await?;
    let rows: Vec<Asset> = state
        .supabase
        .select(
            &token,
            "assets",
            &format!("{}&{}", select_all(), eq("id", id)),
        )
        .await?;
    let asset = rows
        .into_iter()
        .next()
        .ok_or_else(|| AppError::NotFound("Asset introuvable".into()))?;
    let workspace = workspace_for(&state, &token, user.id).await?;
    if asset.workspace_id != workspace.id {
        return Err(AppError::Forbidden("Asset inaccessible.".into()).into());
    }
    let mime = asset
        .mime_type
        .clone()
        .unwrap_or_else(|| "application/octet-stream".into());
    let path = confined_storage_path(&state.config.storage_dir, &asset.storage_key).await?;
    crate::http_range_stream::stream_file(&path, &mime, &headers).await
}

async fn webhook(
    State(state): State<Arc<AppState>>,
    Path(provider): Path<String>,
    headers: HeaderMap,
    body: Bytes,
) -> Result<Json<serde_json::Value>, ApiError> {
    // Kling and Gemini document optional signed callbacks, but this route is
    // not registered as those provider endpoints. Auth stays the operator
    // shared secret in `x-webhook-secret`. HMAC is not applied: this app has
    // no provider signing secret, and inventing one would not match Kling or
    // Veo. Compare in constant time and fail closed before parsing JSON.
    authenticate_webhook(&state, &headers)?;

    let payload: serde_json::Value = serde_json::from_slice(&body)
        .map_err(|_| AppError::BadRequest("JSON webhook invalide.".into()))?;

    let event_id = payload
        .get("event_id")
        .or_else(|| payload.get("id"))
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| AppError::BadRequest("event_id manquant.".into()))?
        .to_string();

    if let Some(external_id) = webhook_external_job_id(&payload) {
        if !is_server_issued_job_id(&provider, external_id) {
            return Err(AppError::BadRequest("Identifiant de tâche invalide.".into()).into());
        }
    }

    let Some(token) = state.supabase.service_token() else {
        return Err(AppError::Other(anyhow::anyhow!("service token missing")).into());
    };

    let stored = persist_webhook_event(&state, token, &provider, &event_id, &payload).await?;
    if stored.already_processed {
        return Ok(Json(json!({ "ok": true, "duplicate": true })));
    }

    // Live webhook_events currently uses processed_at as the completion
    // marker. REST has no lock for an unfinished row, so processed_at is
    // written only after the provider_jobs update succeeds. Concurrent
    // retries of that unfinished event can still both apply.
    let apply_payload = stored.payload.unwrap_or(payload);
    if let Some(external_id) = webhook_external_job_id(&apply_payload) {
        if !is_server_issued_job_id(&provider, external_id) {
            return Err(AppError::BadRequest("Identifiant de tâche invalide.".into()).into());
        }
        apply_webhook_job_update(&state, token, &provider, external_id, &apply_payload).await?;
    }

    mark_webhook_processed(&state, token, &provider, &event_id, stored.status_column).await?;

    Ok(Json(
        json!({ "ok": true, "provider": provider, "event_id": event_id }),
    ))
}

fn authenticate_webhook(state: &AppState, headers: &HeaderMap) -> Result<(), AppError> {
    let Some(secret) = state
        .config
        .webhook_secret
        .as_deref()
        .filter(|value| !value.is_empty())
    else {
        return Err(AppError::Unauthorized("Webhook non signé.".into()));
    };
    let provided = headers
        .get("x-webhook-secret")
        .and_then(|v| v.to_str().ok())
        .unwrap_or_default();
    if provided.is_empty() || !constant_time_eq(provided.as_bytes(), secret.as_bytes()) {
        return Err(AppError::Unauthorized("Webhook non signé.".into()));
    }
    Ok(())
}

fn webhook_external_job_id(payload: &serde_json::Value) -> Option<&str> {
    payload
        .get("job_id")
        .or_else(|| payload.get("task_id"))
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|value| !value.is_empty())
}

struct StoredWebhookEvent {
    already_processed: bool,
    payload: Option<serde_json::Value>,
    status_column: bool,
}

fn webhook_event_is_processed(row: &serde_json::Value) -> bool {
    let processed_at = row
        .get("processed_at")
        .and_then(|value| value.as_str())
        .map(str::trim)
        .filter(|value| !value.is_empty());
    if processed_at.is_some() {
        return true;
    }
    row.get("status").and_then(|value| value.as_str()) == Some("processed")
}

fn webhook_row_has_status_column(row: &serde_json::Value) -> bool {
    row.get("status").is_some()
}

async fn persist_webhook_event(
    state: &AppState,
    token: &str,
    provider: &str,
    event_id: &str,
    payload: &serde_json::Value,
) -> Result<StoredWebhookEvent, AppError> {
    // Omit status on insert so live tables without webhook_events.status still
    // accept the row. When the additive column exists, the default is processing.
    let inserted = state
        .supabase
        .insert::<serde_json::Value>(
            token,
            "webhook_events",
            json!({
                "provider": provider,
                "event_id": event_id,
                "payload": payload
            }),
        )
        .await;
    match inserted {
        Ok(rows) => Ok(StoredWebhookEvent {
            already_processed: false,
            payload: Some(payload.clone()),
            status_column: rows.first().is_some_and(webhook_row_has_status_column),
        }),
        Err(AppError::Conflict(_)) => {
            let existing = load_webhook_event(state, token, provider, event_id).await?;
            Ok(StoredWebhookEvent {
                already_processed: webhook_event_is_processed(&existing),
                payload: existing.get("payload").cloned(),
                status_column: webhook_row_has_status_column(&existing),
            })
        }
        Err(_) => Err(AppError::Other(anyhow::anyhow!("webhook insert failed"))),
    }
}

async fn load_webhook_event(
    state: &AppState,
    token: &str,
    provider: &str,
    event_id: &str,
) -> Result<serde_json::Value, AppError> {
    let rows: Vec<serde_json::Value> = state
        .supabase
        .select(
            token,
            "webhook_events",
            &format!(
                "{}&{}&{}",
                select_all(),
                eq("provider", provider),
                eq("event_id", event_id)
            ),
        )
        .await
        .map_err(|_| AppError::Other(anyhow::anyhow!("webhook lookup failed")))?;
    rows.into_iter()
        .next()
        .ok_or_else(|| AppError::Other(anyhow::anyhow!("webhook lookup failed")))
}

async fn apply_webhook_job_update(
    state: &AppState,
    token: &str,
    provider: &str,
    external_id: &str,
    payload: &serde_json::Value,
) -> Result<(), AppError> {
    let status = webhook_status(payload.get("status").and_then(|v| v.as_str()));
    if let Err(err) = state
        .supabase
        .update::<serde_json::Value>(
            token,
            "provider_jobs",
            &format!(
                "{}&{}",
                eq("provider", provider),
                eq("external_job_id", external_id)
            ),
            json!({
                "status": status,
                "response_payload": payload,
                "last_checked_at": chrono::Utc::now()
            }),
        )
        .await
    {
        tracing::error!("webhook provider_jobs update failed: {err:?}");
        return Err(AppError::Other(anyhow::anyhow!("webhook update failed")));
    }
    Ok(())
}

async fn mark_webhook_processed(
    state: &AppState,
    token: &str,
    provider: &str,
    event_id: &str,
    status_column: bool,
) -> Result<(), AppError> {
    let processed_at = chrono::Utc::now();
    if status_column {
        match patch_webhook_processed(
            state,
            token,
            provider,
            event_id,
            json!({
                "status": "processed",
                "processed_at": processed_at
            }),
        )
        .await
        {
            Ok(()) => return Ok(()),
            Err(err) => {
                tracing::warn!(
                    "webhook status mark unavailable; recording processed_at only: {err:?}"
                );
            }
        }
    }
    patch_webhook_processed(
        state,
        token,
        provider,
        event_id,
        json!({ "processed_at": processed_at }),
    )
    .await
}

async fn patch_webhook_processed(
    state: &AppState,
    token: &str,
    provider: &str,
    event_id: &str,
    body: serde_json::Value,
) -> Result<(), AppError> {
    let updated = state
        .supabase
        .update::<serde_json::Value>(
            token,
            "webhook_events",
            &format!("{}&{}", eq("provider", provider), eq("event_id", event_id)),
            body,
        )
        .await
        .map_err(|err| {
            tracing::error!("webhook processed mark failed: {err:?}");
            AppError::Other(anyhow::anyhow!("webhook update failed"))
        })?;
    if updated.is_empty() {
        return Err(AppError::Other(anyhow::anyhow!("webhook update failed")));
    }
    Ok(())
}

#[derive(Debug, serde::Deserialize)]
struct WorkspaceMember {
    workspace_id: Uuid,
}

#[derive(Debug, serde::Deserialize)]
struct WorkspaceMemberRole {
    role: String,
}

pub(crate) async fn workspace_for(
    state: &AppState,
    token: &str,
    user_id: Uuid,
) -> Result<Workspace, AppError> {
    let workspaces: Vec<Workspace> = state
        .supabase
        .select(
            token,
            "workspaces",
            &format!("{}&{}", select_all(), eq("owner_id", user_id)),
        )
        .await?;
    if let Some(workspace) = workspaces.into_iter().next() {
        return Ok(workspace);
    }

    let members: Vec<WorkspaceMember> = state
        .supabase
        .select(
            token,
            "workspace_members",
            &format!("{}&{}", select_all(), eq("user_id", user_id)),
        )
        .await
        .unwrap_or_default();
    let Some(member) = members.into_iter().next() else {
        return Err(AppError::NotFound("Workspace introuvable".into()));
    };
    let member_workspaces: Vec<Workspace> = state
        .supabase
        .select(
            token,
            "workspaces",
            &format!("{}&{}", select_all(), eq("id", member.workspace_id)),
        )
        .await?;
    member_workspaces
        .into_iter()
        .next()
        .ok_or_else(|| AppError::NotFound("Workspace introuvable".into()))
}

pub(crate) async fn load_generation(
    state: &AppState,
    token: &str,
    id: Uuid,
) -> Result<Generation, AppError> {
    let rows: Vec<Generation> = state
        .supabase
        .select(
            token,
            "generations",
            &format!("{}&{}", select_all(), eq("id", id)),
        )
        .await?;
    rows.into_iter()
        .next()
        .ok_or_else(|| AppError::NotFound("Génération introuvable".into()))
}

pub(crate) async fn enqueue_job(
    state: &AppState,
    token: &str,
    generation_id: Uuid,
    workspace_id: Uuid,
    kind: &str,
    payload: serde_json::Value,
    idempotency_key: String,
) {
    let service = state.supabase.service_token().unwrap_or(token);
    let _ = state
        .supabase
        .insert::<serde_json::Value>(
            service,
            "jobs",
            json!({
                "generation_id": generation_id,
                "workspace_id": workspace_id,
                "kind": kind,
                "status": "queued",
                "payload": payload,
                "idempotency_key": idempotency_key
            }),
        )
        .await;
}

pub(crate) enum JobKind {
    Run,
    Reassemble,
    Regenerate(String),
}

pub(crate) fn spawn_or_defer(
    state: &Arc<AppState>,
    token: String,
    generation_id: Uuid,
    kind: JobKind,
) {
    if state.supabase.service_token().is_some() {
        return;
    }
    let bg_state = state.clone();
    tokio::spawn(async move {
        let result = match kind {
            JobKind::Run => {
                run_generation(&bg_state.config, &bg_state.supabase, &token, generation_id).await
            }
            JobKind::Reassemble => {
                reassemble(&bg_state.config, &bg_state.supabase, &token, generation_id).await
            }
            JobKind::Regenerate(shot_id) => {
                run_regenerate_shot(
                    &bg_state.config,
                    &bg_state.supabase,
                    &token,
                    generation_id,
                    &shot_id,
                )
                .await
            }
        };
        if let Err(err) = result {
            tracing::error!("generation failed: {err:?}");
            fail_generation(&bg_state.supabase, &token, generation_id, &err.to_string()).await;
        }
    });
}

fn bound_duration_seconds(seconds: i32) -> Result<i32, AppError> {
    if !(8..=180).contains(&seconds) {
        return Err(AppError::BadRequest(
            "La durée doit être comprise entre 8 et 180 secondes.".into(),
        ));
    }
    Ok(seconds)
}

fn reject_if_generation_running(generation: &Generation) -> Result<(), AppError> {
    if !matches!(
        generation.status.as_str(),
        "completed" | "failed" | "cancelled"
    ) {
        return Err(AppError::Conflict(
            "La génération est déjà en cours.".into(),
        ));
    }
    Ok(())
}

fn write_token<'a>(state: &'a AppState, user_token: &'a str) -> &'a str {
    state
        .supabase
        .service_token()
        .filter(|token| !token.is_empty())
        .unwrap_or(user_token)
}

pub(crate) async fn require_workspace_editor(
    state: &AppState,
    token: &str,
    user_id: Uuid,
    workspace_id: Uuid,
) -> Result<(), AppError> {
    let members: Vec<WorkspaceMemberRole> = state
        .supabase
        .select(
            token,
            "workspace_members",
            &format!(
                "{}&{}&{}",
                select_all(),
                eq("workspace_id", workspace_id),
                eq("user_id", user_id)
            ),
        )
        .await?;
    if let Some(member) = members.into_iter().next() {
        if member.role == "owner" || member.role == "editor" {
            return Ok(());
        }
        return Err(AppError::Forbidden(
            "Écriture réservée au propriétaire ou à un éditeur.".into(),
        ));
    }
    let workspaces: Vec<Workspace> = state
        .supabase
        .select(
            token,
            "workspaces",
            &format!("{}&{}", select_all(), eq("id", workspace_id)),
        )
        .await?;
    if workspaces
        .into_iter()
        .next()
        .is_some_and(|workspace| workspace.owner_id == user_id)
    {
        return Ok(());
    }
    Err(AppError::Forbidden(
        "Écriture réservée au propriétaire ou à un éditeur.".into(),
    ))
}

fn constant_time_eq(left: &[u8], right: &[u8]) -> bool {
    let mut diff = left.len() ^ right.len();
    let max = left.len().max(right.len());
    for index in 0..max {
        let a = left.get(index).copied().unwrap_or(0);
        let b = right.get(index).copied().unwrap_or(0);
        diff |= (a ^ b) as usize;
    }
    diff == 0
}

fn webhook_status(raw: Option<&str>) -> &'static str {
    match raw.unwrap_or("processing") {
        "queued" => "queued",
        "submitted" => "submitted",
        "processing" => "processing",
        "succeeded" | "success" | "completed" => "succeeded",
        "failed" | "error" => "failed",
        "cancelled" | "canceled" => "cancelled",
        _ => "unknown",
    }
}

async fn confined_storage_path(storage_dir: &FsPath, key: &str) -> Result<PathBuf, AppError> {
    if !storage_key_is_safe(key) {
        return Err(AppError::NotFound("Fichier introuvable.".into()));
    }
    let root = tokio::fs::canonicalize(storage_dir)
        .await
        .map_err(|_| AppError::NotFound("Fichier introuvable.".into()))?;
    let candidate = storage_dir.join(key);
    let canonical = tokio::fs::canonicalize(&candidate)
        .await
        .map_err(|_| AppError::NotFound("Fichier introuvable.".into()))?;
    if !path_is_within(&root, &canonical) {
        return Err(AppError::NotFound("Fichier introuvable.".into()));
    }
    Ok(canonical)
}

fn path_is_within(root: &FsPath, candidate: &FsPath) -> bool {
    fn strip_verbatim(path: &FsPath) -> PathBuf {
        let text = path.to_string_lossy();
        if let Some(stripped) = text.strip_prefix(r"\\?\") {
            PathBuf::from(stripped)
        } else {
            path.to_path_buf()
        }
    }
    let root = strip_verbatim(root);
    let candidate = strip_verbatim(candidate);
    candidate == root || candidate.starts_with(&root)
}

fn server_music_key(workspace_id: Uuid, generation_id: Uuid, ext: &str) -> String {
    format!("{workspace_id}/{generation_id}/music/custom.{ext}")
}

fn is_server_music_key(workspace_id: Uuid, generation_id: Uuid, key: &str) -> bool {
    ["mp3", "wav", "m4a", "aac", "ogg"]
        .into_iter()
        .any(|ext| key == server_music_key(workspace_id, generation_id, ext))
}

async fn allowed_generation_music_path(
    storage_dir: &FsPath,
    workspace_id: Uuid,
    generation_id: Uuid,
    stored: Option<&str>,
) -> Option<PathBuf> {
    let key = stored?;
    if !is_server_music_key(workspace_id, generation_id, key) {
        return None;
    }
    confined_storage_path(storage_dir, key).await.ok()
}

pub(crate) async fn auth(
    state: &AppState,
    headers: &HeaderMap,
) -> Result<(String, zyliad_core::models::AuthUser), AppError> {
    let token = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
        .ok_or_else(|| AppError::Unauthorized("Token manquant.".into()))?
        .to_string();
    let user = state.supabase.user_from_token(&token).await?;
    Ok((token, user))
}

pub(crate) struct ApiError(pub AppError);

impl From<AppError> for ApiError {
    fn from(value: AppError) -> Self {
        Self(value)
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let status =
            StatusCode::from_u16(self.0.status_code()).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
        (status, self.0.to_string()).into_response()
    }
}

#[allow(dead_code)]
fn _keep_provider_job(_: &ProviderJob) {}
