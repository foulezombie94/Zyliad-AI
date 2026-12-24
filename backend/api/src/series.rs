//! Series HTTP handlers: CRUD, character links, episodes, memory, preview,
//! generation, and episode ideas. Episode generation reserves credits and
//! uses `spawn_or_defer` the same way project generations do.

use std::sync::Arc;

use axum::extract::{Path, State};
use axum::http::HeaderMap;
use axum::Json;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use uuid::Uuid;
use zyliad_core::credits::{refund_reservation, reserve};
use zyliad_core::error::AppError;
use zyliad_core::models::{
    AttachSeriesCharacterRequest, Character, CreateEpisodeRequest, CreateSeriesRequest, Episode,
    EpisodeScene, Generation, PatchEpisodeRequest, PatchSeriesMemoryRequest, PatchSeriesRequest,
    Project, Series, SeriesCharacterLink, SeriesMemory,
};
use zyliad_core::moderation::validate_prompt;
use zyliad_core::supabase::{eq, order_desc, select_all};
use zyliad_providers::llm::LlmRequest;
use zyliad_providers::ProviderRegistry;
use zyliad_story::build_package_with_theme;

use crate::routes::{
    auth, enqueue_job, require_workspace_editor, spawn_or_defer, workspace_for, ApiError, JobKind,
};
use crate::state::AppState;

#[derive(Debug, Serialize)]
pub struct SeriesListItem {
    #[serde(flatten)]
    series: Series,
    character_count: usize,
    episode_count: usize,
}

#[derive(Debug, Serialize)]
pub struct SeriesDetail {
    #[serde(flatten)]
    series: Series,
    characters: Vec<Character>,
    episodes: Vec<Episode>,
    memory: SeriesMemory,
}

#[derive(Debug, Serialize)]
pub struct EpisodeDetail {
    #[serde(flatten)]
    episode: Episode,
    scenes: Vec<EpisodeScene>,
}

#[derive(Debug, Deserialize)]
pub struct GenerateEpisodeRequest {
    pub image_model: Option<String>,
    pub video_model: Option<String>,
    pub subtitles: Option<bool>,
    pub music: Option<bool>,
}

pub async fn list_series(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Vec<SeriesListItem>>, ApiError> {
    let (token, _) = auth(&state, &headers).await?;
    let series: Vec<Series> = state
        .supabase
        .select(
            &token,
            "series",
            &format!("{}&{}", select_all(), order_desc("updated_at")),
        )
        .await?;
    let links: Vec<SeriesCharacterLink> = state
        .supabase
        .select(&token, "series_characters", select_all())
        .await
        .unwrap_or_default();
    let episodes: Vec<Episode> = state
        .supabase
        .select(&token, "episodes", select_all())
        .await
        .unwrap_or_default();
    Ok(Json(
        series
            .into_iter()
            .map(|item| SeriesListItem {
                character_count: links
                    .iter()
                    .filter(|link| link.series_id == item.id)
                    .count(),
                episode_count: episodes
                    .iter()
                    .filter(|episode| episode.series_id == item.id)
                    .count(),
                series: item,
            })
            .collect(),
    ))
}

pub async fn create_series(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<CreateSeriesRequest>,
) -> Result<Json<Series>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let title = bound_series_title(body.title.trim())?;
    let logline = bound_optional_text(body.logline.as_deref(), MAX_LOGLINE, "Le logline")?;
    let custom_style =
        bound_optional_text(body.custom_style.as_deref(), MAX_CUSTOM_STYLE, "Le style")?;
    let theme = normalize_theme(body.theme.as_deref());
    let image_model = normalize_image_model(body.image_model.as_deref());
    let video_model = normalize_video_model(body.video_model.as_deref());
    let subtitles = body.subtitles.unwrap_or(true);
    let music = body.music.unwrap_or(true);
    let format = match body.format.as_deref() {
        Some("horizontal") => "horizontal",
        Some("square") => "square",
        _ => "vertical",
    };
    let workspace = workspace_for(&state, &token, user.id).await?;
    require_workspace_editor(&state, &token, user.id, workspace.id).await?;
    let rows: Vec<Series> = state
        .supabase
        .insert(
            &token,
            "series",
            json!({
                "workspace_id": workspace.id,
                "created_by": user.id,
                "title": title,
                "logline": logline.clone().unwrap_or_default(),
                "theme": theme,
                "custom_style": custom_style,
                "format": format,
                "image_model": image_model,
                "video_model": video_model,
                "subtitles": subtitles,
                "music": music,
                "status": "draft"
            }),
        )
        .await?;
    let series = rows
        .into_iter()
        .next()
        .ok_or_else(|| AppError::Other(anyhow::anyhow!("series insert failed")))?;
    let _: Vec<SeriesMemory> = state
        .supabase
        .insert(
            &token,
            "series_memory",
            json!({
                "series_id": series.id,
                "workspace_id": workspace.id,
                "summary": series.logline,
            }),
        )
        .await?;
    Ok(Json(series))
}

pub async fn get_series(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<SeriesDetail>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let series = load_series(&state, &token, id).await?;
    let links: Vec<SeriesCharacterLink> = state
        .supabase
        .select(
            &token,
            "series_characters",
            &format!("{}&{}", select_all(), eq("series_id", id)),
        )
        .await?;
    let mut characters = Vec::new();
    for link in links {
        let rows: Vec<Character> = state
            .supabase
            .select(
                &token,
                "characters",
                &format!("{}&{}", select_all(), eq("id", link.character_id)),
            )
            .await?;
        if let Some(character) = rows.into_iter().next() {
            characters.push(character);
        }
    }
    let episodes: Vec<Episode> = state
        .supabase
        .select(
            &token,
            "episodes",
            &format!("{}&{}&order=number.asc", select_all(), eq("series_id", id)),
        )
        .await?;
    let memory = load_memory(&state, &token, user.id, &series).await?;
    Ok(Json(SeriesDetail {
        series,
        characters,
        episodes,
        memory,
    }))
}

pub async fn patch_series(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(body): Json<PatchSeriesRequest>,
) -> Result<Json<Series>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let series = load_series(&state, &token, id).await?;
    require_workspace_editor(&state, &token, user.id, series.workspace_id).await?;
    let mut patch = json!({ "updated_at": chrono::Utc::now() });
    if let Some(title) = body.title {
        patch["title"] = json!(bound_series_title(title.trim())?);
    }
    if let Some(logline) = body.logline {
        patch["logline"] = json!(bound_text(&logline, MAX_LOGLINE, "Le logline")?);
    }
    if let Some(format) = body.format {
        patch["format"] = json!(format);
    }
    if let Some(status) = body.status {
        patch["status"] = json!(status);
    }
    if let Some(custom_style) = body.custom_style {
        patch["custom_style"] = json!(bound_text(&custom_style, MAX_CUSTOM_STYLE, "Le style")?);
    }
    if let Some(image_model) = body.image_model {
        patch["image_model"] = json!(normalize_image_model(Some(&image_model)));
    }
    if let Some(video_model) = body.video_model {
        patch["video_model"] = json!(normalize_video_model(Some(&video_model)));
    }
    if let Some(subtitles) = body.subtitles {
        patch["subtitles"] = json!(subtitles);
    }
    if let Some(music) = body.music {
        patch["music"] = json!(music);
    }
    let rows: Vec<Series> = state
        .supabase
        .update(&token, "series", &eq("id", id), patch)
        .await?;
    rows.into_iter()
        .next()
        .map(Json)
        .ok_or_else(|| AppError::NotFound("Série introuvable".into()).into())
}

pub async fn attach_character(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(body): Json<AttachSeriesCharacterRequest>,
) -> Result<Json<Character>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let series = load_series(&state, &token, id).await?;
    require_workspace_editor(&state, &token, user.id, series.workspace_id).await?;
    let character = if let Some(character_id) = body.character_id {
        let rows: Vec<Character> = state
            .supabase
            .select(
                &token,
                "characters",
                &format!("{}&{}", select_all(), eq("id", character_id)),
            )
            .await?;
        let character = rows
            .into_iter()
            .next()
            .ok_or_else(|| AppError::NotFound("Personnage introuvable".into()))?;
        require_same_workspace(series.workspace_id, character.workspace_id)?;
        character
    } else {
        if body.generate_portrait != Some(false) && !state.tickets.allow_portrait(user.id).await {
            return Err(
                AppError::Conflict("Trop de portraits. Réessaie dans une minute.".into()).into(),
            );
        }
        let request = zyliad_core::models::CreateCharacterRequest {
            name: body.name.clone().unwrap_or_default(),
            appearance: body.appearance.clone(),
            personality: body.personality.clone(),
            wardrobe: body.wardrobe.clone(),
            voice: body.voice.clone(),
            role: body.role.clone(),
            theme: body.theme.clone().or(Some(series.theme.clone())),
            source: body.source.clone(),
            image_base64: body.image_base64.clone(),
            image_mime: body.image_mime.clone(),
            image_model: body.image_model.clone(),
            generate_portrait: body.generate_portrait.or(Some(true)),
        };
        let created =
            crate::characters::insert_character(&state, &token, series.workspace_id, &request)
                .await?;
        let bg_state = state.clone();
        let bg_token = token.clone();
        let bg_user_id = user.id;
        let bg_character = created.clone();
        let bg_request = request.clone();
        tokio::spawn(async move {
            if let Err(err) = crate::characters::finalize_portrait(
                &bg_state,
                &bg_token,
                bg_user_id,
                bg_character,
                &bg_request,
            )
            .await
            {
                tracing::error!("series portrait generation failed: {err:?}");
            }
        });
        created
    };
    let _: Vec<SeriesCharacterLink> = state
        .supabase
        .insert(
            &token,
            "series_characters",
            json!({
                "series_id": series.id,
                "character_id": character.id,
                "workspace_id": series.workspace_id,
                "role": body.role.unwrap_or_default()
            }),
        )
        .await?;
    Ok(Json(character))
}

pub async fn detach_character(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((id, character_id)): Path<(Uuid, Uuid)>,
) -> Result<Json<Value>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let series = load_series(&state, &token, id).await?;
    require_workspace_editor(&state, &token, user.id, series.workspace_id).await?;
    let _: Vec<SeriesCharacterLink> = state
        .supabase
        .delete(
            &token,
            "series_characters",
            &format!(
                "{}&{}",
                eq("series_id", id),
                eq("character_id", character_id)
            ),
        )
        .await?;
    Ok(Json(json!({ "ok": true })))
}

pub async fn create_episode(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(body): Json<CreateEpisodeRequest>,
) -> Result<Json<Episode>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let series = load_series(&state, &token, id).await?;
    require_workspace_editor(&state, &token, user.id, series.workspace_id).await?;
    let prompt = validate_prompt(&body.prompt)?;
    let episodes: Vec<Episode> = state
        .supabase
        .select(
            &token,
            "episodes",
            &format!("{}&{}&order=number.desc", select_all(), eq("series_id", id)),
        )
        .await?;
    let number = episodes
        .first()
        .map(|episode| episode.number + 1)
        .unwrap_or(1);
    let title = body
        .title
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| format!("Épisode {number}"));
    let title = bound_text(title.trim(), MAX_EPISODE_TITLE, "Le titre de l'épisode")?;
    let rows: Vec<Episode> = state
        .supabase
        .insert(
            &token,
            "episodes",
            json!({
                "series_id": series.id,
                "workspace_id": series.workspace_id,
                "created_by": user.id,
                "number": number,
                "title": title,
                "prompt": prompt,
                "status": "draft"
            }),
        )
        .await?;
    let _ = state
        .supabase
        .update::<Series>(
            &token,
            "series",
            &eq("id", series.id),
            json!({ "status": "in_progress", "updated_at": chrono::Utc::now() }),
        )
        .await;
    rows.into_iter()
        .next()
        .map(Json)
        .ok_or_else(|| AppError::Other(anyhow::anyhow!("episode insert failed")).into())
}

pub async fn get_episode(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((id, episode_id)): Path<(Uuid, Uuid)>,
) -> Result<Json<EpisodeDetail>, ApiError> {
    let (token, _) = auth(&state, &headers).await?;
    let _ = load_series(&state, &token, id).await?;
    let episode = load_episode(&state, &token, id, episode_id).await?;
    let scenes: Vec<EpisodeScene> = state
        .supabase
        .select(
            &token,
            "episode_scenes",
            &format!(
                "{}&{}&order=scene_number.asc",
                select_all(),
                eq("episode_id", episode_id)
            ),
        )
        .await?;
    Ok(Json(EpisodeDetail { episode, scenes }))
}

pub async fn patch_episode(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((id, episode_id)): Path<(Uuid, Uuid)>,
    Json(body): Json<PatchEpisodeRequest>,
) -> Result<Json<Episode>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let series = load_series(&state, &token, id).await?;
    require_workspace_editor(&state, &token, user.id, series.workspace_id).await?;
    let _ = load_episode(&state, &token, id, episode_id).await?;
    let mut patch = json!({ "updated_at": chrono::Utc::now() });
    if let Some(title) = body.title {
        patch["title"] = json!(bound_text(
            title.trim(),
            MAX_EPISODE_TITLE,
            "Le titre de l'épisode"
        )?);
    }
    if let Some(prompt) = body.prompt {
        patch["prompt"] = json!(validate_prompt(&prompt)?);
    }
    if let Some(script) = body.script {
        patch["script"] = json!(bound_text(&script, MAX_SCRIPT, "Le script")?);
    }
    if let Some(summary) = body.summary {
        patch["summary"] = json!(bound_text(&summary, MAX_SUMMARY, "Le résumé")?);
    }
    let rows: Vec<Episode> = state
        .supabase
        .update(&token, "episodes", &eq("id", episode_id), patch)
        .await?;
    rows.into_iter()
        .next()
        .map(Json)
        .ok_or_else(|| AppError::NotFound("Épisode introuvable".into()).into())
}

pub async fn preview_episode(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((id, episode_id)): Path<(Uuid, Uuid)>,
) -> Result<Json<EpisodeDetail>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let series = load_series(&state, &token, id).await?;
    require_workspace_editor(&state, &token, user.id, series.workspace_id).await?;
    if !state.tickets.allow_preview(user.id).await {
        return Err(AppError::Conflict(
            "Trop de prévisualisations. Réessaie dans une minute.".into(),
        )
        .into());
    }
    let episode = load_episode(&state, &token, id, episode_id).await?;
    let context =
        validate_series_context(&series_context(&state, &token, user.id, &series).await?)?;
    let prompt = format!(
        "{}\n{}\nContexte série :\n{context}",
        episode.prompt,
        crate::theme::theme_suffix(Some(&series.theme))
    );
    let providers = ProviderRegistry::from_config(&state.config);
    let package = build_package_with_theme(
        &prompt,
        &series.format,
        30,
        providers.llm.as_ref(),
        Some(&series.theme),
    )
    .await
    .map_err(AppError::Other)?;

    let script = format!(
        "{}\n\n{}\n\n{}\n\n{}",
        package.story.hook,
        package.story.beginning,
        package.story.conflict,
        package.story.resolution
    );
    let summary = package.story.logline.clone();
    let _: Vec<Episode> = state
        .supabase
        .update(
            &token,
            "episodes",
            &eq("id", episode.id),
            json!({
                "title": if episode.title.starts_with("Épisode ") { package.story.title.clone() } else { episode.title.clone() },
                "script": script,
                "summary": summary,
                "story": package.story,
                "storyboard": package.storyboard,
                "status": "ready",
                "updated_at": chrono::Utc::now()
            }),
        )
        .await?;

    let _: Vec<EpisodeScene> = state
        .supabase
        .delete(&token, "episode_scenes", &eq("episode_id", episode.id))
        .await
        .unwrap_or_default();
    for shot in &package.storyboard.shots {
        let _: Vec<EpisodeScene> = state
            .supabase
            .insert(
                &token,
                "episode_scenes",
                json!({
                    "episode_id": episode.id,
                    "workspace_id": series.workspace_id,
                    "scene_number": shot.index,
                    "title": shot.camera,
                    "setting": shot.setting,
                    "action": shot.action,
                    "dialogue": shot.dialogue
                }),
            )
            .await?;
    }

    remember_episode(
        &state,
        &token,
        user.id,
        &series,
        &episode,
        &summary,
        &package.story.conflict,
    )
    .await?;
    get_episode(State(state), headers, Path((id, episode_id))).await
}

pub async fn generate_episode(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path((id, episode_id)): Path<(Uuid, Uuid)>,
    body: Option<Json<GenerateEpisodeRequest>>,
) -> Result<Json<Generation>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let series = load_series(&state, &token, id).await?;
    require_workspace_editor(&state, &token, user.id, series.workspace_id).await?;
    if !state.tickets.allow_media_job(user.id).await {
        return Err(
            AppError::Conflict("Trop de générations. Réessaie dans une minute.".into()).into(),
        );
    }
    let settings = body.map(|Json(value)| value);
    let image_model = normalize_image_model(
        settings
            .as_ref()
            .and_then(|value| value.image_model.as_deref())
            .or(Some(series.image_model.as_str())),
    );
    let video_model = normalize_video_model(
        settings
            .as_ref()
            .and_then(|value| value.video_model.as_deref())
            .or(Some(series.video_model.as_str())),
    );
    let subtitles = settings
        .as_ref()
        .and_then(|value| value.subtitles)
        .unwrap_or(series.subtitles);
    let music = settings
        .as_ref()
        .and_then(|value| value.music)
        .unwrap_or(series.music);
    let mut episode = load_episode(&state, &token, id, episode_id).await?;
    if episode.script.trim().is_empty() {
        let _ = preview_episode(
            State(state.clone()),
            headers.clone(),
            Path((id, episode_id)),
        )
        .await?;
        episode = load_episode(&state, &token, id, episode_id).await?;
    }
    let write_token = write_token(&state, &token);
    let context =
        validate_series_context(&series_context(&state, &token, user.id, &series).await?)?;
    let production_prompt = format!(
        "{}\n{}\nContexte série :\n{context}\nScript:\n{}",
        episode.prompt,
        crate::theme::theme_suffix(Some(&series.theme)),
        episode.script
    );
    let projects: Vec<Project> = state
        .supabase
        .insert(
            &token,
            "projects",
            json!({
                "workspace_id": series.workspace_id,
                "created_by": user.id,
                "title": format!("{} · {}", series.title, episode.title),
                "prompt": production_prompt,
                "format": series.format,
                "duration_seconds": 30,
                "status": "draft"
            }),
        )
        .await?;
    let project = projects
        .into_iter()
        .next()
        .ok_or_else(|| AppError::Other(anyhow::anyhow!("project insert failed")))?;
    let generations: Vec<Generation> = state
        .supabase
        .insert(
            write_token,
            "generations",
            json!({
                "project_id": project.id,
                "workspace_id": series.workspace_id,
                "created_by": user.id,
                "status": "queued",
                "current_step": "En file d'attente",
                "progress_completed": 0,
                "progress_total": 12,
                "prompt": project.prompt,
                "estimated_credits": 24,
                "reserved_credits": 0,
                "production_plan": {
                    "image_model": image_model,
                    "video_model": video_model,
                    "subtitles": subtitles,
                    "music": music
                }
            }),
        )
        .await?;
    let mut generation = generations
        .into_iter()
        .next()
        .ok_or_else(|| AppError::Other(anyhow::anyhow!("generation insert failed")))?;
    if let Err(err) = reserve(
        &state.supabase,
        write_token,
        series.workspace_id,
        generation.id,
        24.0,
    )
    .await
    {
        let _ = zyliad_media::pipeline::fail_generation(
            &state.supabase,
            write_token,
            generation.id,
            "Réservation de crédits impossible.",
        )
        .await;
        return Err(err.into());
    }
    match state
        .supabase
        .update::<Generation>(
            write_token,
            "generations",
            &eq("id", generation.id),
            json!({ "reserved_credits": 24 }),
        )
        .await
    {
        Ok(rows) => {
            if let Some(row) = rows.into_iter().next() {
                generation = row;
            } else {
                generation.reserved_credits = Some(24.0);
            }
        }
        Err(err) => {
            let _ = refund_reservation(
                &state.supabase,
                write_token,
                series.workspace_id,
                generation.id,
                24.0,
            )
            .await;
            let _ = zyliad_media::pipeline::fail_generation(
                &state.supabase,
                write_token,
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
            write_token,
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
                    write_token,
                    series.workspace_id,
                    generation.id,
                    24.0,
                )
                .await;
                return Ok(Json(generation));
            }
        }
    }
    let _ = state
        .supabase
        .update::<Episode>(
            &token,
            "episodes",
            &eq("id", episode.id),
            json!({
                "project_id": project.id,
                "generation_id": generation.id,
                "status": "generating",
                "updated_at": chrono::Utc::now()
            }),
        )
        .await;
    enqueue_job(
        &state,
        write_token,
        generation.id,
        series.workspace_id,
        "generation.run",
        json!({ "generation_id": generation.id }),
        format!("generation-{}", generation.id),
    )
    .await;
    spawn_or_defer(&state, token, generation.id, JobKind::Run);
    Ok(Json(generation))
}

pub async fn episode_ideas(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<Value>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    if !state.tickets.allow_preview(user.id).await {
        return Err(AppError::Conflict(
            "Trop de prévisualisations. Réessaie dans une minute.".into(),
        )
        .into());
    }
    let series = load_series(&state, &token, id).await?;
    let context =
        validate_series_context(&series_context(&state, &token, user.id, &series).await?)?;
    let providers = ProviderRegistry::from_config(&state.config);
    let ideas = match providers
        .llm
        .complete_json(LlmRequest {
            system: "Tu proposes des idées d'épisodes. Réponds uniquement en JSON avec ideas: [{title, prompt, summary}].".into(),
            prompt: format!(
                "Série: {}\nUnivers: {}\nContexte:\n{context}\nPropose 3 idées pour le prochain épisode, en continuité.",
                series.title, series.theme
            ),
        })
        .await
    {
        Ok(value) => value,
        Err(_) => json!({
            "ideas": [
                {
                    "title": "Le secret revient",
                    "prompt": format!("Dans {}, un détail oublié de l'épisode précédent refait surface.", series.title),
                    "summary": "La continuité reprend un fil laissé ouvert."
                },
                {
                    "title": "Alliance fragile",
                    "prompt": format!("Deux personnages de {} doivent s'allier malgré une trahison récente.", series.title),
                    "summary": "Les relations évoluent sous pression."
                },
                {
                    "title": "Le lieu interdit",
                    "prompt": format!("Les personnages de {} retournent dans un lieu déjà vu, mais rien n'est pareil.", series.title),
                    "summary": "Un lieu connu change de sens."
                }
            ]
        }),
    };
    Ok(Json(ideas))
}

pub async fn patch_memory(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(body): Json<PatchSeriesMemoryRequest>,
) -> Result<Json<SeriesMemory>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let series = load_series(&state, &token, id).await?;
    require_workspace_editor(&state, &token, user.id, series.workspace_id).await?;
    let _ = load_memory(&state, &token, user.id, &series).await?;
    let mut patch = json!({ "updated_at": chrono::Utc::now() });
    if let Some(summary) = body.summary {
        patch["summary"] = json!(bound_text(&summary, MAX_SUMMARY, "Le résumé")?);
    }
    if let Some(events) = body.events {
        bound_memory_json(&events, "Les événements")?;
        patch["events"] = events;
    }
    if let Some(relationships) = body.relationships {
        bound_memory_json(&relationships, "Les relations")?;
        patch["relationships"] = relationships;
    }
    if let Some(locations) = body.locations {
        bound_memory_json(&locations, "Les lieux")?;
        patch["locations"] = locations;
    }
    if let Some(unresolved) = body.unresolved {
        bound_memory_json(&unresolved, "Les intrigues ouvertes")?;
        patch["unresolved"] = unresolved;
    }
    if let Some(character_arcs) = body.character_arcs {
        bound_memory_json(&character_arcs, "Les arcs personnages")?;
        patch["character_arcs"] = character_arcs;
    }
    let rows: Vec<SeriesMemory> = state
        .supabase
        .update(&token, "series_memory", &eq("series_id", id), patch)
        .await?;
    rows.into_iter()
        .next()
        .map(Json)
        .ok_or_else(|| AppError::NotFound("Mémoire introuvable".into()).into())
}

async fn load_series(state: &AppState, token: &str, id: Uuid) -> Result<Series, AppError> {
    let rows: Vec<Series> = state
        .supabase
        .select(
            token,
            "series",
            &format!("{}&{}", select_all(), eq("id", id)),
        )
        .await?;
    rows.into_iter()
        .next()
        .ok_or_else(|| AppError::NotFound("Série introuvable".into()))
}

async fn load_episode(
    state: &AppState,
    token: &str,
    series_id: Uuid,
    episode_id: Uuid,
) -> Result<Episode, AppError> {
    let rows: Vec<Episode> = state
        .supabase
        .select(
            token,
            "episodes",
            &format!(
                "{}&{}&{}",
                select_all(),
                eq("id", episode_id),
                eq("series_id", series_id)
            ),
        )
        .await?;
    rows.into_iter()
        .next()
        .ok_or_else(|| AppError::NotFound("Épisode introuvable".into()))
}

async fn load_memory(
    state: &AppState,
    token: &str,
    user_id: Uuid,
    series: &Series,
) -> Result<SeriesMemory, AppError> {
    let rows: Vec<SeriesMemory> = state
        .supabase
        .select(
            token,
            "series_memory",
            &format!("{}&{}", select_all(), eq("series_id", series.id)),
        )
        .await?;
    if let Some(memory) = rows.into_iter().next() {
        return Ok(memory);
    }
    if require_workspace_editor(state, token, user_id, series.workspace_id)
        .await
        .is_err()
    {
        return Ok(SeriesMemory {
            series_id: series.id,
            workspace_id: series.workspace_id,
            summary: series.logline.clone(),
            events: json!([]),
            relationships: json!([]),
            locations: json!([]),
            unresolved: json!([]),
            character_arcs: json!([]),
            updated_at: chrono::Utc::now(),
        });
    }
    let created: Vec<SeriesMemory> = state
        .supabase
        .insert(
            token,
            "series_memory",
            json!({
                "series_id": series.id,
                "workspace_id": series.workspace_id,
                "summary": series.logline
            }),
        )
        .await?;
    created
        .into_iter()
        .next()
        .ok_or_else(|| AppError::Other(anyhow::anyhow!("memory insert failed")))
}

async fn series_context(
    state: &AppState,
    token: &str,
    user_id: Uuid,
    series: &Series,
) -> Result<String, AppError> {
    let detail_links: Vec<SeriesCharacterLink> = state
        .supabase
        .select(
            token,
            "series_characters",
            &format!("{}&{}", select_all(), eq("series_id", series.id)),
        )
        .await?;
    let mut cast = Vec::new();
    for link in detail_links {
        let rows: Vec<Character> = state
            .supabase
            .select(
                token,
                "characters",
                &format!("{}&{}", select_all(), eq("id", link.character_id)),
            )
            .await?;
        if let Some(character) = rows.into_iter().next() {
            let appearance = character
                .appearance
                .get("description")
                .and_then(Value::as_str)
                .unwrap_or("");
            let wardrobe = character
                .appearance
                .get("wardrobe")
                .and_then(Value::as_str)
                .unwrap_or("");
            let personality = character
                .identity
                .get("personality")
                .and_then(Value::as_str)
                .unwrap_or("");
            let theme = character
                .appearance
                .get("theme")
                .and_then(Value::as_str)
                .unwrap_or(series.theme.as_str());
            cast.push(format!(
                "{} ({}) — {} {} Personnalité: {}. Style: {}. Fiche visuelle verrouillée, même visage et même tenue.",
                character.name, link.role, appearance, wardrobe, personality, theme
            ));
        }
    }
    let episodes: Vec<Episode> = state
        .supabase
        .select(
            token,
            "episodes",
            &format!(
                "{}&{}&order=number.asc",
                select_all(),
                eq("series_id", series.id)
            ),
        )
        .await?;
    let previous = episodes
        .iter()
        .filter(|episode| !episode.summary.trim().is_empty())
        .map(|episode| format!("E{} {}: {}", episode.number, episode.title, episode.summary))
        .collect::<Vec<_>>()
        .join(" | ");
    let memory = load_memory(state, token, user_id, series).await?;
    Ok(format!(
        "Série: {}\nUnivers: {}\nStyle: {}\nPersonnages: {}\nMémoire: {}\nÉvénements: {}\nRelations: {}\nLieux: {}\nIntrigues ouvertes: {}\nÉpisodes précédents: {}",
        series.title,
        series.theme,
        series.custom_style.clone().unwrap_or_default(),
        if cast.is_empty() { "aucun".into() } else { cast.join("; ") },
        memory.summary,
        memory.events,
        memory.relationships,
        memory.locations,
        memory.unresolved,
        if previous.is_empty() { "aucun".into() } else { previous }
    ))
}

async fn remember_episode(
    state: &AppState,
    token: &str,
    user_id: Uuid,
    series: &Series,
    episode: &Episode,
    summary: &str,
    conflict: &str,
) -> Result<(), AppError> {
    let memory = load_memory(state, token, user_id, series).await?;
    let mut events = memory.events.as_array().cloned().unwrap_or_default();
    events.push(json!({
        "episode": episode.number,
        "title": episode.title,
        "summary": summary
    }));
    let mut unresolved = memory.unresolved.as_array().cloned().unwrap_or_default();
    unresolved.push(json!(conflict));
    let next_summary = if memory.summary.trim().is_empty() {
        format!("E{}: {summary}", episode.number)
    } else {
        format!("{} | E{}: {summary}", memory.summary, episode.number)
    };
    let next_summary = truncate_chars(&next_summary, MAX_SUMMARY);
    let _: Vec<SeriesMemory> = state
        .supabase
        .update(
            token,
            "series_memory",
            &eq("series_id", series.id),
            json!({
                "summary": next_summary,
                "events": events,
                "unresolved": unresolved,
                "updated_at": chrono::Utc::now()
            }),
        )
        .await?;
    Ok(())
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

const MAX_TITLE: usize = 120;
const MAX_LOGLINE: usize = 2000;
const MAX_CUSTOM_STYLE: usize = 2000;
const MAX_SUMMARY: usize = 4000;
const MAX_EPISODE_TITLE: usize = 120;
const MAX_SCRIPT: usize = 20000;
const MAX_MEMORY_JSON_BYTES: usize = 32_768;
const MAX_MEMORY_JSON_DEPTH: usize = 8;

fn write_token<'a>(state: &'a AppState, user_token: &'a str) -> &'a str {
    state
        .supabase
        .service_token()
        .filter(|token| !token.is_empty())
        .unwrap_or(user_token)
}

fn bound_series_title(title: &str) -> Result<String, AppError> {
    if title.chars().count() < 2 {
        return Err(AppError::BadRequest(
            "Le nom de la série est trop court.".into(),
        ));
    }
    bound_text(title, MAX_TITLE, "Le nom de la série")
}

fn bound_optional_text(
    value: Option<&str>,
    max: usize,
    label: &str,
) -> Result<Option<String>, AppError> {
    match value {
        Some(text) => Ok(Some(bound_text(text, max, label)?)),
        None => Ok(None),
    }
}

fn bound_text(value: &str, max: usize, label: &str) -> Result<String, AppError> {
    if value.chars().count() > max {
        return Err(AppError::BadRequest(format!(
            "{label} dépasse la limite de {max} caractères."
        )));
    }
    Ok(value.to_string())
}

fn bound_memory_json(value: &Value, label: &str) -> Result<(), AppError> {
    let encoded = serde_json::to_vec(value)
        .map_err(|_| AppError::BadRequest(format!("{label} sont invalides.")))?;
    if encoded.len() > MAX_MEMORY_JSON_BYTES {
        return Err(AppError::BadRequest(format!(
            "{label} dépassent la taille autorisée."
        )));
    }
    if json_depth(value) > MAX_MEMORY_JSON_DEPTH {
        return Err(AppError::BadRequest(format!(
            "{label} sont trop imbriqués."
        )));
    }
    Ok(())
}

fn json_depth(value: &Value) -> usize {
    match value {
        Value::Array(items) => 1 + items.iter().map(json_depth).max().unwrap_or(0),
        Value::Object(map) => 1 + map.values().map(json_depth).max().unwrap_or(0),
        _ => 0,
    }
}

fn truncate_chars(value: &str, max: usize) -> String {
    value.chars().take(max).collect()
}

fn truncate_bytes(value: &str, max: usize) -> String {
    if value.len() <= max {
        return value.to_string();
    }
    let mut end = max;
    while end > 0 && !value.is_char_boundary(end) {
        end -= 1;
    }
    value[..end].to_string()
}

fn validate_series_context(context: &str) -> Result<String, AppError> {
    let trimmed = context.trim();
    if trimmed.is_empty() {
        return Ok(String::new());
    }
    let mut start = 0;
    while start < trimmed.len() {
        let mut end = (start + 4000).min(trimmed.len());
        while end > start && !trimmed.is_char_boundary(end) {
            end -= 1;
        }
        if end == start {
            break;
        }
        let window = &trimmed[start..end];
        if window.len() >= 12 {
            validate_prompt(window)?;
        } else {
            let mut padded = window.to_string();
            while padded.len() < 12 {
                padded.push(' ');
            }
            validate_prompt(&padded)?;
        }
        if end == trimmed.len() {
            break;
        }
        let mut next = end.saturating_sub(32);
        while next > start && !trimmed.is_char_boundary(next) {
            next -= 1;
        }
        start = if next <= start { end } else { next };
    }
    let bounded = truncate_bytes(trimmed, 4000);
    if bounded.trim().len() >= 12 {
        Ok(validate_prompt(bounded.trim())?)
    } else {
        Ok(bounded)
    }
}

fn require_same_workspace(
    series_workspace_id: Uuid,
    character_workspace_id: Uuid,
) -> Result<(), AppError> {
    if series_workspace_id != character_workspace_id {
        return Err(AppError::Forbidden(
            "Le personnage n'appartient pas au workspace de la série.".into(),
        ));
    }
    Ok(())
}

fn normalize_theme(theme: Option<&str>) -> &'static str {
    match theme.unwrap_or("realistic") {
        "fruit" => "fruit",
        "anime" => "anime",
        "horror" => "horror",
        "clay" => "clay",
        "animals" => "animals",
        "objects" => "objects",
        "micro-drama" => "micro-drama",
        "pov" => "pov",
        "vlog" => "vlog",
        "explainer" => "explainer",
        "custom" => "custom",
        _ => "realistic",
    }
}

#[cfg(test)]
mod tests {
    use super::require_same_workspace;
    use uuid::Uuid;
    use zyliad_core::error::AppError;

    #[test]
    fn attach_allows_same_workspace() {
        let workspace_id = Uuid::nil();
        assert!(require_same_workspace(workspace_id, workspace_id).is_ok());
    }

    #[test]
    fn attach_rejects_cross_workspace_character() {
        let series_workspace = Uuid::from_u128(1);
        let character_workspace = Uuid::from_u128(2);
        let err = require_same_workspace(series_workspace, character_workspace).unwrap_err();
        assert!(matches!(err, AppError::Forbidden(_)));
    }
}
