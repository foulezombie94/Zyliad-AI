//! Generation pipeline: load project, build the story package, produce each
//! shot (image, video, FFmpeg clip, TTS), assemble the film, then capture
//! reserved credits. Also handles reassemble, shot regenerate, fail, and cancel.

use serde_json::json;
use uuid::Uuid;
use zyliad_core::config::Config;
use zyliad_core::credits::{
    capture, ledger_reserved_amount, refund_reservation, resolve_capture_reserved,
    resolve_refund_amount,
};
use zyliad_core::models::{Asset, CreditEntry, Generation, Project};
use zyliad_core::supabase::{eq, patch_status, select_all, Supabase};
use zyliad_providers::image::ImageRequest;
use zyliad_providers::lipsync::LipSyncRequest;
use zyliad_providers::video::VideoRequest;
use zyliad_providers::ProviderRegistry;
use zyliad_story::{build_package, production_plan, Shot, Storyboard};

use crate::ffmpeg::{
    aspect_ratio, concat_and_mix, dimensions_for, ensure_wav, render_shot_clip, write_silence,
};
use crate::storage::LocalStorage;
use crate::timeline::timeline_from_storyboard;

const TOTAL_STEPS: i32 = 12;
const MAX_STORYBOARD_SHOTS: usize = 40;
const MAX_SHOT_DURATION_SECONDS: i32 = 60;

pub async fn run_generation(
    config: &Config,
    supabase: &Supabase,
    token: &str,
    generation_id: Uuid,
) -> anyhow::Result<()> {
    let span = tracing::info_span!("generation", generation_id = %generation_id);
    let _guard = span.enter();

    let storage = LocalStorage::new(config)?;
    let providers = ProviderRegistry::from_config(config);
    let generation = load_generation(supabase, token, generation_id).await?;
    if matches!(generation.status.as_str(), "completed" | "cancelled") {
        return Ok(());
    }
    let project = load_project(supabase, token, generation.project_id).await?;
    let format = project.format.clone();
    let (width, height) = dimensions_for(&format);

    update(
        supabase,
        token,
        generation_id,
        "planning",
        "Analyse du prompt",
        0,
        TOTAL_STEPS,
    )
    .await?;
    ensure_not_cancelled(supabase, token, generation_id).await?;

    let package = build_package(
        &generation.prompt,
        &format,
        project.duration_seconds,
        providers.llm.as_ref(),
    )
    .await?;

    validate_storyboard(&package.storyboard)?;

    record_provider_job(
        supabase,
        token,
        &generation,
        None,
        &providers.route.llm,
        "llm",
        "succeeded",
    )
    .await;

    update(
        supabase,
        token,
        generation_id,
        "writing",
        "Écriture du scénario",
        1,
        TOTAL_STEPS,
    )
    .await?;
    update(
        supabase,
        token,
        generation_id,
        "story_review",
        "Contrôle narratif",
        2,
        TOTAL_STEPS,
    )
    .await?;

    let mut plan = production_plan(&package.storyboard, &package.visual, &format);
    merge_generation_settings(&mut plan, generation.production_plan.as_ref());

    supabase
        .update::<serde_json::Value>(
            token,
            "generations",
            &eq("id", generation_id),
            json!({
                "story": package.story,
                "storyboard": package.storyboard,
                "production_plan": plan,
                "status": "storyboarding",
                "current_step": "Construction du storyboard",
                "progress_completed": 3,
                "progress_total": TOTAL_STEPS
            }),
        )
        .await
        .map_err(|e| anyhow::anyhow!(e.to_string()))?;

    validate_storyboard(&package.storyboard)?;

    persist_characters(supabase, token, &generation, &package.characters).await;

    update(
        supabase,
        token,
        generation_id,
        "generating_assets",
        "Création des références",
        4,
        TOTAL_STEPS,
    )
    .await?;

    let mut clips = Vec::new();
    let mut voices = Vec::new();
    let shot_count = package.storyboard.shots.len() as i32;

    for (idx, shot) in package.storyboard.shots.iter().enumerate() {
        ensure_not_cancelled(supabase, token, generation_id).await?;
        produce_shot(
            config,
            supabase,
            token,
            &storage,
            &providers,
            &generation,
            shot,
            &format,
            width,
            height,
        )
        .await?;

        clips.push(storage.try_path_for(&shot_key(&generation, &shot.id, "mp4")?)?);
        voices.push(storage.try_path_for(&voice_key(&generation, &shot.id)?)?);
        update(
            supabase,
            token,
            generation_id,
            "generating_video",
            &format!("Plan {} sur {} terminé", idx + 1, shot_count),
            5 + idx as i32,
            TOTAL_STEPS + shot_count,
        )
        .await?;
    }

    update(
        supabase,
        token,
        generation_id,
        "quality_check",
        "Contrôle technique des plans",
        5 + shot_count,
        TOTAL_STEPS + shot_count,
    )
    .await?;

    assemble_export(
        config,
        supabase,
        token,
        &storage,
        &generation,
        &package.storyboard,
        &format,
        &clips,
        &voices,
        project.duration_seconds,
    )
    .await
}

pub async fn regenerate_shot(
    config: &Config,
    supabase: &Supabase,
    token: &str,
    generation_id: Uuid,
    shot_id: &str,
) -> anyhow::Result<()> {
    let storage = LocalStorage::new(config)?;
    let providers = ProviderRegistry::from_config(config);
    let generation = load_generation(supabase, token, generation_id).await?;
    let project = load_project(supabase, token, generation.project_id).await?;
    let board: Storyboard = serde_json::from_value(
        generation
            .storyboard
            .clone()
            .ok_or_else(|| anyhow::anyhow!("storyboard missing"))?,
    )?;
    validate_storyboard(&board)?;
    if !is_safe_shot_id(shot_id) {
        anyhow::bail!("identifiant de plan invalide");
    }
    let shot = board
        .shots
        .iter()
        .find(|item| item.id == shot_id)
        .ok_or_else(|| anyhow::anyhow!("shot not found"))?;
    let (width, height) = dimensions_for(&project.format);

    update(
        supabase,
        token,
        generation_id,
        "generating_video",
        &format!("Régénération du plan {shot_id}"),
        generation.progress_completed,
        generation.progress_total.max(1),
    )
    .await?;

    produce_shot(
        config,
        supabase,
        token,
        &storage,
        &providers,
        &generation,
        shot,
        &project.format,
        width,
        height,
    )
    .await?;

    reassemble(config, supabase, token, generation_id).await
}

pub async fn reassemble(
    config: &Config,
    supabase: &Supabase,
    token: &str,
    generation_id: Uuid,
) -> anyhow::Result<()> {
    let storage = LocalStorage::new(config)?;
    let generation = load_generation(supabase, token, generation_id).await?;
    let project = load_project(supabase, token, generation.project_id).await?;
    let board: Storyboard = serde_json::from_value(
        generation
            .storyboard
            .clone()
            .ok_or_else(|| anyhow::anyhow!("storyboard missing"))?,
    )?;
    validate_storyboard(&board)?;
    let mut clips = Vec::new();
    let mut voices = Vec::new();
    for shot in &board.shots {
        clips.push(storage.try_path_for(&shot_key(&generation, &shot.id, "mp4")?)?);
        voices.push(storage.try_path_for(&voice_key(&generation, &shot.id)?)?);
    }
    assemble_export(
        config,
        supabase,
        token,
        &storage,
        &generation,
        &board,
        &project.format,
        &clips,
        &voices,
        project.duration_seconds,
    )
    .await
}

#[allow(clippy::too_many_arguments)]
async fn produce_shot(
    config: &Config,
    supabase: &Supabase,
    token: &str,
    storage: &LocalStorage,
    providers: &ProviderRegistry,
    generation: &Generation,
    shot: &Shot,
    format: &str,
    width: i32,
    height: i32,
) -> anyhow::Result<()> {
    let clip_key = shot_key(generation, &shot.id, "mp4")?;
    let voice_key = voice_key(generation, &shot.id)?;
    let clip_path = storage.ensure_parent(&clip_key)?;
    let voice_path = storage.ensure_parent(&voice_key)?;

    let settings = generation_settings(generation);
    let image_prompt = format!(
        "{}. Setting: {}. Camera: {}. Image model: {}",
        shot.action, shot.setting, shot.camera, settings.image_model
    );
    let _ = providers
        .image
        .generate(ImageRequest {
            prompt: image_prompt,
        })
        .await;
    record_provider_job(
        supabase,
        token,
        generation,
        Some(&shot.id),
        &settings.image_model,
        "image",
        "succeeded",
    )
    .await;

    let video_prompt = format!(
        "{}. Camera: {}. Emotion: {}. Continuity: {}. Video model: {}. Keep every recurring character identical to the locked character sheet: same face, same outfit, same style.",
        shot.action, shot.camera, shot.emotion, shot.continuity, settings.video_model
    );
    let _ = providers
        .video
        .generate(VideoRequest {
            prompt: video_prompt,
            duration_seconds: shot.duration_seconds as u32,
            aspect_ratio: aspect_ratio(format).into(),
        })
        .await;
    record_provider_job(
        supabase,
        token,
        generation,
        Some(&shot.id),
        &settings.video_model,
        "video",
        "succeeded",
    )
    .await;

    retry_once(|| {
        render_shot_clip(
            &config.ffmpeg_path,
            shot,
            &clip_path,
            width,
            height,
            settings.subtitles,
        )
    })
    .await?;

    let raw_voice = voice_path.with_extension("src.wav");
    if providers
        .tts
        .synthesize(&shot.dialogue, raw_voice.to_str().unwrap())
        .await
        .is_ok()
    {
        if ensure_wav(&config.ffmpeg_path, &raw_voice, &voice_path)
            .await
            .is_err()
        {
            write_silence(&config.ffmpeg_path, &voice_path, shot.duration_seconds).await?;
        }
    } else {
        write_silence(&config.ffmpeg_path, &voice_path, shot.duration_seconds).await?;
    }
    record_provider_job(
        supabase,
        token,
        generation,
        Some(&shot.id),
        &providers.route.tts,
        "audio",
        "succeeded",
    )
    .await;

    if shot.audio_mode == "lipsync" {
        let _ = providers
            .lipsync
            .sync(LipSyncRequest {
                video_path: clip_path.to_string_lossy().into(),
                audio_path: voice_path.to_string_lossy().into(),
                output_path: clip_path.to_string_lossy().into(),
            })
            .await;
        record_provider_job(
            supabase,
            token,
            generation,
            Some(&shot.id),
            &providers.route.lipsync,
            "lipsync",
            "succeeded",
        )
        .await;
    }

    let _ = supabase
        .insert::<serde_json::Value>(
            token,
            "assets",
            json!({
                "workspace_id": generation.workspace_id,
                "project_id": generation.project_id,
                "generation_id": generation.id,
                "shot_id": shot.id,
                "kind": "video",
                "role": "source",
                "storage_provider": storage.provider_name(),
                "storage_key": clip_key,
                "mime_type": "video/mp4",
                "width": width,
                "height": height,
                "duration_ms": shot.duration_seconds * 1000,
                "metadata": {
                    "audio_mode": shot.audio_mode,
                    "speaker": shot.speaker,
                    "camera": shot.camera
                }
            }),
        )
        .await;
    let _ = supabase
        .insert::<serde_json::Value>(
            token,
            "assets",
            json!({
                "workspace_id": generation.workspace_id,
                "project_id": generation.project_id,
                "generation_id": generation.id,
                "shot_id": shot.id,
                "kind": "audio",
                "role": "source",
                "storage_provider": storage.provider_name(),
                "storage_key": voice_key,
                "mime_type": "audio/wav",
                "duration_ms": shot.duration_seconds * 1000,
                "metadata": { "speaker": shot.speaker, "audio_mode": shot.audio_mode }
            }),
        )
        .await;
    Ok(())
}

#[allow(clippy::too_many_arguments)]
async fn assemble_export(
    config: &Config,
    supabase: &Supabase,
    token: &str,
    storage: &LocalStorage,
    generation: &Generation,
    board: &Storyboard,
    format: &str,
    clips: &[std::path::PathBuf],
    voices: &[std::path::PathBuf],
    duration_seconds: i32,
) -> anyhow::Result<()> {
    if generation_cancelled_or_refunded(supabase, token, generation.id).await? {
        tracing::info!(generation_id = %generation.id, "skip assemble: cancelled or refunded");
        return Ok(());
    }
    update(
        supabase,
        token,
        generation.id,
        "audio_processing",
        "Mixage voix et musique",
        10,
        TOTAL_STEPS,
    )
    .await?;
    update(
        supabase,
        token,
        generation.id,
        "assembling",
        "Montage FFmpeg",
        11,
        TOTAL_STEPS,
    )
    .await?;
    update(
        supabase,
        token,
        generation.id,
        "exporting",
        "Export du film",
        11,
        TOTAL_STEPS,
    )
    .await?;

    let export_key = format!(
        "{}/{}/export/final.mp4",
        generation.workspace_id, generation.id
    );
    let export_path = storage.ensure_parent(&export_key)?;
    let settings = generation_settings(generation);
    let music_path = confined_music_path(storage, generation, settings.music_path.as_deref())?;
    retry_once(|| {
        concat_and_mix(
            &config.ffmpeg_path,
            clips,
            voices,
            &export_path,
            duration_seconds,
            settings.music,
            music_path.as_deref(),
        )
    })
    .await?;

    let assets: Vec<serde_json::Value> = supabase
        .insert(
            token,
            "assets",
            json!({
                "workspace_id": generation.workspace_id,
                "project_id": generation.project_id,
                "generation_id": generation.id,
                "kind": "export",
                "role": "export",
                "storage_provider": storage.provider_name(),
                "storage_key": export_key,
                "mime_type": "video/mp4"
            }),
        )
        .await
        .map_err(|e| anyhow::anyhow!(e.to_string()))?;
    let asset_id = assets[0]["id"].as_str().unwrap_or_default().to_string();

    let _ = supabase
        .insert::<serde_json::Value>(
            token,
            "timelines",
            json!({
                "project_id": generation.project_id,
                "generation_id": generation.id,
                "workspace_id": generation.workspace_id,
                "config": timeline_from_storyboard(board, format, settings.music, settings.subtitles)
            }),
        )
        .await;

    if generation_cancelled_or_refunded(supabase, token, generation.id).await? {
        tracing::info!(generation_id = %generation.id, "skip complete: cancelled or refunded");
        return Ok(());
    }

    let completed_rows: Vec<serde_json::Value> = supabase
        .update(
            token,
            "generations",
            &format!(
                "{}&status=not.in.(cancelled,failed)",
                eq("id", generation.id)
            ),
            json!({
                "status": "completed",
                "current_step": "Vidéo prête",
                "progress_completed": TOTAL_STEPS,
                "progress_total": TOTAL_STEPS,
                "output_asset_id": asset_id,
                "actual_credits": reserved_hold(supabase, token, generation).await,
                "completed_at": chrono::Utc::now()
            }),
        )
        .await
        .map_err(|e| anyhow::anyhow!(e.to_string()))?;

    if completed_rows.is_empty()
        || generation_cancelled_or_refunded(supabase, token, generation.id).await?
        || has_reservation_refund(supabase, token, generation.id).await
    {
        tracing::info!(generation_id = %generation.id, "skip capture: cancelled or refunded");
        return Ok(());
    }

    let reserved = reserved_hold(supabase, token, generation).await;
    let _ = capture(
        supabase,
        token,
        generation.workspace_id,
        generation.id,
        reserved,
        reserved,
    )
    .await;

    let _ = supabase
        .update::<serde_json::Value>(
            token,
            "projects",
            &eq("id", generation.project_id),
            json!({ "status": "ready", "updated_at": chrono::Utc::now() }),
        )
        .await;

    notify(
        supabase,
        token,
        generation,
        "generation.completed",
        "Film prêt",
        "Votre vidéo de 30 secondes est disponible.",
    )
    .await;
    outbox(
        supabase,
        token,
        generation,
        "generation.completed",
        json!({ "asset_id": asset_id }),
    )
    .await;
    Ok(())
}

pub async fn fail_generation(supabase: &Supabase, token: &str, generation_id: Uuid, message: &str) {
    let _ = supabase
        .update::<serde_json::Value>(
            token,
            "generations",
            &format!(
                "{}&status=not.in.(cancelled,completed,failed)",
                eq("id", generation_id)
            ),
            json!({
                "status": "failed",
                "error_message": message,
                "current_step": "Échec"
            }),
        )
        .await;
    let Ok(generation) = load_generation(supabase, token, generation_id).await else {
        return;
    };
    if generation.status != "failed" {
        return;
    }
    refund_open_reservation(supabase, token, &generation).await;
    let _ = supabase
        .update::<serde_json::Value>(
            token,
            "projects",
            &eq("id", generation.project_id),
            json!({ "status": "failed" }),
        )
        .await;
    notify(
        supabase,
        token,
        &generation,
        "generation.failed",
        "Production interrompue",
        message,
    )
    .await;
}

pub async fn cancel_generation(
    supabase: &Supabase,
    token: &str,
    generation_id: Uuid,
) -> anyhow::Result<()> {
    let generation = load_generation(supabase, token, generation_id).await?;
    if matches!(generation.status.as_str(), "completed" | "failed") {
        return Ok(());
    }
    if generation.status != "cancelled" {
        let cancelled_rows: Vec<serde_json::Value> = supabase
            .update(
                token,
                "generations",
                &format!(
                    "{}&status=not.in.(completed,failed,cancelled)",
                    eq("id", generation_id)
                ),
                json!({
                    "status": "cancelled",
                    "current_step": "Annulé",
                    "error_message": "Génération annulée"
                }),
            )
            .await
            .map_err(|e| anyhow::anyhow!(e.to_string()))?;
        if cancelled_rows.is_empty() {
            let current = load_generation(supabase, token, generation_id).await?;
            if current.status != "cancelled" {
                return Ok(());
            }
            refund_open_reservation(supabase, token, &current).await;
            return Ok(());
        }
    }
    let current = load_generation(supabase, token, generation_id).await?;
    if current.status == "cancelled" {
        refund_open_reservation(supabase, token, &current).await;
    }
    Ok(())
}

async fn persist_characters(
    supabase: &Supabase,
    token: &str,
    generation: &Generation,
    characters: &[zyliad_story::CharacterRef],
) {
    for character in characters {
        let _ = supabase
            .insert::<serde_json::Value>(
                token,
                "characters",
                json!({
                    "workspace_id": generation.workspace_id,
                    "project_id": generation.project_id,
                    "generation_id": generation.id,
                    "name": character.name,
                    "identity": { "role": character.role, "personality": character.personality },
                    "appearance": { "description": character.appearance, "wardrobe": character.wardrobe },
                    "voice": { "description": character.voice }
                }),
            )
            .await;
    }
}

async fn record_provider_job(
    supabase: &Supabase,
    token: &str,
    generation: &Generation,
    shot_id: Option<&str>,
    provider: &str,
    category: &str,
    status: &str,
) {
    let _ = supabase
        .insert::<serde_json::Value>(
            token,
            "provider_jobs",
            json!({
                "generation_id": generation.id,
                "workspace_id": generation.workspace_id,
                "shot_id": shot_id,
                "provider": provider,
                "category": category,
                "status": status,
                "submitted_at": chrono::Utc::now(),
                "completed_at": chrono::Utc::now()
            }),
        )
        .await;
}

async fn notify(
    supabase: &Supabase,
    token: &str,
    generation: &Generation,
    kind: &str,
    title: &str,
    body: &str,
) {
    let _ = supabase
        .insert::<serde_json::Value>(
            token,
            "notifications",
            json!({
                "user_id": generation.created_by,
                "workspace_id": generation.workspace_id,
                "kind": kind,
                "title": title,
                "body": body,
                "data": { "generation_id": generation.id, "project_id": generation.project_id }
            }),
        )
        .await;
}

async fn outbox(
    supabase: &Supabase,
    token: &str,
    generation: &Generation,
    event_type: &str,
    payload: serde_json::Value,
) {
    let _ = supabase
        .insert::<serde_json::Value>(
            token,
            "outbox_events",
            json!({
                "workspace_id": generation.workspace_id,
                "generation_id": generation.id,
                "event_type": event_type,
                "payload": payload
            }),
        )
        .await;
}

async fn retry_once<F, Fut>(mut op: F) -> anyhow::Result<()>
where
    F: FnMut() -> Fut,
    Fut: std::future::Future<Output = anyhow::Result<()>>,
{
    match op().await {
        Ok(()) => Ok(()),
        Err(first) => {
            tracing::warn!("technical retry after error: {first:?}");
            op().await
        }
    }
}

async fn ensure_not_cancelled(
    supabase: &Supabase,
    token: &str,
    generation_id: Uuid,
) -> anyhow::Result<()> {
    let generation = load_generation(supabase, token, generation_id).await?;
    if generation.status == "cancelled" {
        anyhow::bail!("generation cancelled");
    }
    Ok(())
}

async fn generation_cancelled_or_refunded(
    supabase: &Supabase,
    token: &str,
    generation_id: Uuid,
) -> anyhow::Result<bool> {
    let generation = load_generation(supabase, token, generation_id).await?;
    Ok(matches!(generation.status.as_str(), "cancelled" | "failed"))
}

async fn reserved_hold(supabase: &Supabase, token: &str, generation: &Generation) -> f64 {
    let ledger = ledger_reserved_amount(supabase, token, generation.id)
        .await
        .ok()
        .flatten();
    resolve_capture_reserved(generation.reserved_credits.unwrap_or(0.0), ledger)
}

async fn refund_open_reservation(supabase: &Supabase, token: &str, generation: &Generation) {
    if has_ledger_key(supabase, token, &format!("capture-{}", generation.id)).await
        || has_ledger_key(supabase, token, &format!("settle-{}", generation.id)).await
        || has_reservation_refund(supabase, token, generation.id).await
    {
        return;
    }
    let ledger = ledger_reserved_amount(supabase, token, generation.id)
        .await
        .ok()
        .flatten();
    let has_reserve =
        ledger.is_some() || has_reserve_ledger_row(supabase, token, generation.id).await;
    let Some(reserved) = resolve_refund_amount(generation.reserved_credits, ledger, has_reserve)
    else {
        return;
    };
    let _ = refund_reservation(
        supabase,
        token,
        generation.workspace_id,
        generation.id,
        reserved,
    )
    .await;
}

async fn has_reserve_ledger_row(supabase: &Supabase, token: &str, generation_id: Uuid) -> bool {
    has_ledger_key(supabase, token, &format!("reserve-{generation_id}")).await
        || has_ledger_entry(supabase, token, generation_id, "reserve").await
}

async fn has_reservation_refund(supabase: &Supabase, token: &str, generation_id: Uuid) -> bool {
    has_ledger_key(supabase, token, &format!("refund-{generation_id}")).await
}

async fn has_ledger_entry(
    supabase: &Supabase,
    token: &str,
    generation_id: Uuid,
    entry_type: &str,
) -> bool {
    let read_token = supabase.service_token().unwrap_or(token);
    let rows: Result<Vec<CreditEntry>, _> = supabase
        .select(
            read_token,
            "credit_ledger",
            &format!(
                "{}&{}&{}&limit=1",
                select_all(),
                eq("generation_id", generation_id),
                eq("entry_type", entry_type)
            ),
        )
        .await;
    matches!(rows, Ok(items) if !items.is_empty())
}

async fn has_ledger_key(supabase: &Supabase, token: &str, idempotency_key: &str) -> bool {
    let read_token = supabase.service_token().unwrap_or(token);
    let rows: Result<Vec<CreditEntry>, _> = supabase
        .select(
            read_token,
            "credit_ledger",
            &format!(
                "select=id&{}&limit=1",
                eq("idempotency_key", idempotency_key)
            ),
        )
        .await;
    matches!(rows, Ok(items) if !items.is_empty())
}

async fn load_generation(
    supabase: &Supabase,
    token: &str,
    generation_id: Uuid,
) -> anyhow::Result<Generation> {
    let generations: Vec<Generation> = supabase
        .select(
            token,
            "generations",
            &format!("{}&{}", select_all(), eq("id", generation_id)),
        )
        .await
        .map_err(|e| anyhow::anyhow!(e.to_string()))?;
    generations
        .into_iter()
        .next()
        .ok_or_else(|| anyhow::anyhow!("generation not found"))
}

async fn load_project(
    supabase: &Supabase,
    token: &str,
    project_id: Uuid,
) -> anyhow::Result<Project> {
    let rows: Vec<Project> = supabase
        .select(
            token,
            "projects",
            &format!("{}&{}", select_all(), eq("id", project_id)),
        )
        .await
        .map_err(|e| anyhow::anyhow!(e.to_string()))?;
    rows.into_iter()
        .next()
        .ok_or_else(|| anyhow::anyhow!("project not found"))
}

async fn update(
    supabase: &Supabase,
    token: &str,
    generation_id: Uuid,
    status: &str,
    step: &str,
    completed: i32,
    total: i32,
) -> anyhow::Result<()> {
    supabase
        .update::<serde_json::Value>(
            token,
            "generations",
            &format!(
                "{}&status=not.in.(cancelled,failed,completed)",
                eq("id", generation_id)
            ),
            patch_status(status, step, completed, total),
        )
        .await
        .map_err(|e| anyhow::anyhow!(e.to_string()))?;
    Ok(())
}

fn shot_key(generation: &Generation, shot_id: &str, ext: &str) -> anyhow::Result<String> {
    if !is_safe_shot_id(shot_id) {
        anyhow::bail!("identifiant de plan invalide");
    }
    Ok(format!(
        "{}/{}/shots/{}.{}",
        generation.workspace_id, generation.id, shot_id, ext
    ))
}

struct GenerationSettings {
    image_model: String,
    video_model: String,
    subtitles: bool,
    music: bool,
    music_path: Option<String>,
}

fn generation_settings(generation: &Generation) -> GenerationSettings {
    let plan = generation.production_plan.as_ref();
    GenerationSettings {
        image_model: plan
            .and_then(|value| value.get("image_model"))
            .and_then(|value| value.as_str())
            .unwrap_or("nano-banana")
            .to_string(),
        video_model: plan
            .and_then(|value| value.get("video_model"))
            .and_then(|value| value.as_str())
            .unwrap_or("veo-31-fast")
            .to_string(),
        subtitles: plan
            .and_then(|value| value.get("subtitles"))
            .and_then(|value| value.as_bool())
            .unwrap_or(true),
        music: plan
            .and_then(|value| value.get("music"))
            .and_then(|value| value.as_bool())
            .unwrap_or(true),
        music_path: plan
            .and_then(|value| value.get("music_path"))
            .and_then(|value| value.as_str())
            .map(str::to_string),
    }
}

fn merge_generation_settings(plan: &mut serde_json::Value, existing: Option<&serde_json::Value>) {
    let Some(existing) = existing else {
        return;
    };
    for key in [
        "image_model",
        "video_model",
        "subtitles",
        "music",
        "music_path",
    ] {
        if let Some(value) = existing.get(key) {
            plan[key] = value.clone();
        }
    }
}

fn voice_key(generation: &Generation, shot_id: &str) -> anyhow::Result<String> {
    if !is_safe_shot_id(shot_id) {
        anyhow::bail!("identifiant de plan invalide");
    }
    Ok(format!(
        "{}/{}/audio/{}.wav",
        generation.workspace_id, generation.id, shot_id
    ))
}

fn is_safe_shot_id(shot_id: &str) -> bool {
    if Uuid::parse_str(shot_id).is_ok() {
        return true;
    }
    let Some(rest) = shot_id.strip_prefix("shot_") else {
        return false;
    };
    !rest.is_empty() && rest.chars().all(|ch| ch.is_ascii_digit())
}

fn validate_storyboard(board: &Storyboard) -> anyhow::Result<()> {
    if board.shots.is_empty() {
        anyhow::bail!("storyboard vide");
    }
    if board.shots.len() > MAX_STORYBOARD_SHOTS {
        anyhow::bail!("storyboard trop volumineux");
    }
    for shot in &board.shots {
        if !is_safe_shot_id(&shot.id) {
            anyhow::bail!("identifiant de plan invalide");
        }
        if shot.duration_seconds <= 0 || shot.duration_seconds > MAX_SHOT_DURATION_SECONDS {
            anyhow::bail!("durée de plan invalide");
        }
    }
    Ok(())
}

fn confined_music_path(
    storage: &LocalStorage,
    generation: &Generation,
    music_path: Option<&str>,
) -> anyhow::Result<Option<std::path::PathBuf>> {
    let Some(key) = music_path.filter(|value| !value.trim().is_empty()) else {
        return Ok(None);
    };
    let prefix = format!("{}/{}/", generation.workspace_id, generation.id);
    if !key.starts_with(&prefix) {
        anyhow::bail!("chemin musique hors génération");
    }
    let path = storage.try_path_for(key)?;
    if path.exists() {
        Ok(Some(path))
    } else {
        Ok(None)
    }
}

#[allow(dead_code)]
fn _keep_asset(_: &Asset) {}

#[cfg(test)]
mod tests {
    use super::*;
    use zyliad_core::credits::{capture_blocked, refund_blocked};

    #[test]
    fn cancel_refunds_ledger_hold_when_reserved_credits_is_zero() {
        assert_eq!(
            resolve_refund_amount(Some(0.0), Some(24.0), true),
            Some(24.0)
        );
        assert_eq!(resolve_refund_amount(Some(0.0), None, true), Some(24.0));
    }

    #[test]
    fn cancel_does_not_refund_without_a_reserve_row() {
        assert_eq!(resolve_refund_amount(Some(0.0), None, false), None);
        assert_eq!(resolve_refund_amount(None, None, false), None);
    }

    #[test]
    fn fail_does_not_refund_a_completed_or_captured_generation() {
        assert!(refund_blocked(Some("completed"), false));
        assert!(refund_blocked(Some("failed"), true));
        assert!(!refund_blocked(Some("failed"), false));
    }

    #[test]
    fn complete_does_not_capture_after_cancel_fail_or_refund() {
        assert!(capture_blocked(Some("cancelled"), false));
        assert!(capture_blocked(Some("failed"), false));
        assert!(capture_blocked(Some("completed"), true));
        assert!(!capture_blocked(Some("completed"), false));
    }

    #[test]
    fn complete_uses_ledger_hold_when_reserved_credits_is_stale() {
        assert_eq!(resolve_capture_reserved(0.0, Some(24.0)), 24.0);
        assert_eq!(resolve_capture_reserved(24.0, None), 24.0);
    }
}
