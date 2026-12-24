//! HTTP router for `zyliad-api`: health, account, projects, generations, Ask,
//! characters, series, assets, webhooks, and editor routes.
//! Auth is `Authorization: Bearer` via [`auth`]. With `SUPABASE_SECRET_KEY`,
//! generation work is enqueued on `jobs`; otherwise [`spawn_or_defer`] runs it
//! in this process.

use std::sync::Arc;

use axum::extract::{Path, Query, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::{delete, get, patch, post};
use axum::{Json, Router};
use base64::Engine;
use serde_json::json;
use uuid::Uuid;
use zyliad_core::credits::{current_balance, reserve};
use zyliad_core::error::AppError;
use zyliad_core::models::{
    Asset, CreateProjectRequest, CreditEntry, Generation, MeResponse, Notification,
    PatchShotRequest, Profile, Project, ProviderJob, StoryPreviewRequest, Workspace,
};
use zyliad_core::moderation::validate_prompt;
use zyliad_core::supabase::{eq, order_desc, select_all};
use zyliad_media::pipeline::{
    cancel_generation, fail_generation, reassemble, regenerate_shot as run_regenerate_shot,
    run_generation,
};
use zyliad_media::storage::LocalStorage;
use zyliad_providers::ProviderRegistry;

use crate::sse::{generation_events, generation_events_ticket};
use crate::state::AppState;

pub fn router(state: Arc<AppState>) -> Router {
    Router::new()
        .route("/health", get(|| async { "ok" }))
        .route("/v1/me", get(me))
        .route("/v1/projects", get(list_projects).post(create_project))
        .route("/v1/projects/{id}", get(get_project))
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
                "duration_seconds": body.duration_seconds.unwrap_or(30),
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
    Ok(bytes)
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

    let credits = current_balance(&state.supabase, &token, project.workspace_id).await?;
    if credits < 24.0 {
        return Err(AppError::Conflict("Crédits insuffisants.".into()).into());
    }

    let rows: Vec<Generation> = state
        .supabase
        .insert(
            &token,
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
                "estimated_credits": 24,
                "reserved_credits": 24,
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

    if let Some(raw) = settings
        .music_base64
        .as_deref()
        .filter(|value| !value.trim().is_empty())
    {
        let bytes = decode_music(raw)?;
        let ext = music_extension(settings.music_mime.as_deref())?;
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
            return Err(AppError::BadRequest("La musique dépasse 10 minutes.".into()).into());
        }
        let mut plan = generation
            .production_plan
            .clone()
            .unwrap_or_else(|| json!({}));
        plan["music"] = json!(true);
        plan["music_path"] = json!(key);
        let updated: Vec<Generation> = state
            .supabase
            .update(
                &token,
                "generations",
                &eq("id", generation.id),
                json!({ "production_plan": plan }),
            )
            .await?;
        if let Some(row) = updated.into_iter().next() {
            generation = row;
        }
    }

    reserve(
        &state.supabase,
        &token,
        project.workspace_id,
        generation.id,
        24.0,
    )
    .await?;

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
        &token,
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
    let (token, _) = auth(&state, &headers).await?;
    let generation = load_generation(&state, &token, id).await?;
    enqueue_job(
        &state,
        &token,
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
    let (token, _) = auth(&state, &headers).await?;
    let mut generation = load_generation(&state, &token, id).await?;
    let mut board = generation
        .storyboard
        .clone()
        .ok_or_else(|| AppError::BadRequest("Storyboard indisponible.".into()))?;
    if let Some(shots) = board.get_mut("shots").and_then(|v| v.as_array_mut()) {
        if let Some(shot) = shots.iter_mut().find(|shot| shot["id"] == shot_id) {
            if let Some(dialogue) = body.dialogue {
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
            &token,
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
    let (token, _) = auth(&state, &headers).await?;
    let generation = load_generation(&state, &token, id).await?;
    enqueue_job(
        &state,
        &token,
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
    let (token, _) = auth(&state, &headers).await?;
    let generation = load_generation(&state, &token, id).await?;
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
            video_path: storage.path_for(&video.storage_key),
            voice_path: voice.map(|asset| storage.path_for(&asset.storage_key)),
            in_point: clip.in_point,
            out_point: clip.out_point,
            dialogue: clip.dialogue.clone().unwrap_or_default(),
        });
    }

    let music_path = generation
        .production_plan
        .as_ref()
        .and_then(|plan| plan.get("music_path"))
        .and_then(|value| value.as_str())
        .map(|key| storage.path_for(key))
        .filter(|path| path.exists());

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
    let bg_token = token.clone();
    let bg_generation = generation.clone();
    let bg_export_key = export_key.clone();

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
    let (token, _) = auth(&state, &headers).await?;
    cancel_generation(&state.supabase, &token, id)
        .await
        .map_err(AppError::Other)?;
    Ok(Json(json!({ "ok": true, "status": "cancelled" })))
}

async fn preview_story(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<StoryPreviewRequest>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let (_token, _) = auth(&state, &headers).await?;
    let prompt = validate_prompt(&body.prompt)?;
    let providers = ProviderRegistry::from_config(&state.config);
    let package = zyliad_story::build_package_with_theme(
        &prompt,
        body.format.as_deref().unwrap_or("vertical"),
        body.duration_seconds.unwrap_or(30),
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
        let storage = LocalStorage::new(&state.config).map_err(AppError::from)?;
        return crate::http_range_stream::stream_file(
            &storage.path_for(&ticket.storage_key),
            &ticket.mime,
            &headers,
        )
        .await;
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
    let storage = LocalStorage::new(&state.config).map_err(AppError::from)?;
    let mime = asset
        .mime_type
        .clone()
        .unwrap_or_else(|| "application/octet-stream".into());
    crate::http_range_stream::stream_file(&storage.path_for(&asset.storage_key), &mime, &headers)
        .await
}

async fn webhook(
    State(state): State<Arc<AppState>>,
    Path(provider): Path<String>,
    headers: HeaderMap,
    Json(payload): Json<serde_json::Value>,
) -> Result<Json<serde_json::Value>, ApiError> {
    if let Some(secret) = &state.config.webhook_secret {
        let provided = headers
            .get("x-webhook-secret")
            .and_then(|v| v.to_str().ok())
            .unwrap_or_default();
        if provided != secret {
            return Err(AppError::Unauthorized("Webhook non signé.".into()).into());
        }
    }

    let event_id = payload
        .get("event_id")
        .or_else(|| payload.get("id"))
        .and_then(|v| v.as_str())
        .unwrap_or("anonymous")
        .to_string();

    if let Some(token) = state.supabase.service_token() {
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
        if inserted.is_err() {
            return Ok(Json(json!({ "ok": true, "duplicate": true })));
        }

        if let Some(external_id) = payload
            .get("job_id")
            .or_else(|| payload.get("task_id"))
            .and_then(|v| v.as_str())
        {
            let status = payload
                .get("status")
                .and_then(|v| v.as_str())
                .unwrap_or("processing");
            let _ = state
                .supabase
                .update::<serde_json::Value>(
                    token,
                    "provider_jobs",
                    &eq("external_job_id", external_id),
                    json!({
                        "status": status,
                        "response_payload": payload,
                        "last_checked_at": chrono::Utc::now()
                    }),
                )
                .await;
        }
    }

    Ok(Json(
        json!({ "ok": true, "provider": provider, "event_id": event_id }),
    ))
}

#[derive(Debug, serde::Deserialize)]
struct WorkspaceMember {
    workspace_id: Uuid,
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
    let _ = state
        .supabase
        .insert::<serde_json::Value>(
            token,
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
