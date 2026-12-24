use std::sync::Arc;

use axum::extract::{Path, State};
use axum::http::HeaderMap;
use axum::Json;
use base64::Engine;
use serde_json::{json, Value};
use uuid::Uuid;
use zyliad_core::error::AppError;
use zyliad_core::models::{Character, CreateCharacterRequest, PatchCharacterRequest};
use zyliad_core::supabase::{eq, order_desc, select_all};
use zyliad_media::portrait::{normalize_reference_portrait, render_description_portrait};
use zyliad_media::storage::LocalStorage;

use crate::routes::{auth, require_workspace_editor, workspace_for, ApiError};
use crate::state::AppState;

pub async fn list_characters(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Vec<Character>>, ApiError> {
    let (token, _) = auth(&state, &headers).await?;
    let rows = state
        .supabase
        .select(
            &token,
            "characters",
            &format!(
                "{}&generation_id=is.null&{}",
                select_all(),
                order_desc("created_at")
            ),
        )
        .await?;
    Ok(Json(rows))
}

pub async fn create_character(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<CreateCharacterRequest>,
) -> Result<Json<Character>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    validate_character_image_fields(body.image_base64.as_deref(), body.image_mime.as_deref())?;
    let workspace = workspace_for(&state, &token, user.id).await?;
    require_workspace_editor(&state, &token, user.id, workspace.id).await?;
    if body.generate_portrait != Some(false) && !state.tickets.allow_portrait(user.id).await {
        return Err(
            AppError::Conflict("Trop de portraits. Réessaie dans une minute.".into()).into(),
        );
    }
    let character = insert_character(&state, &token, workspace.id, &body).await?;
    if body.generate_portrait != Some(false) {
        let bg_state = state.clone();
        let bg_token = token.clone();
        let bg_user_id = user.id;
        let bg_character = character.clone();
        let bg_body = body.clone();
        tokio::spawn(async move {
            if let Err(err) =
                finalize_portrait(&bg_state, &bg_token, bg_user_id, bg_character, &bg_body).await
            {
                tracing::error!("portrait generation failed: {err:?}");
            }
        });
    }
    Ok(Json(character))
}

pub async fn patch_character(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(body): Json<PatchCharacterRequest>,
) -> Result<Json<Character>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let current = load_character(&state, &token, id).await?;
    require_workspace_editor(&state, &token, user.id, current.workspace_id).await?;
    let name = body
        .name
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or(current.name.as_str());
    if name.len() < 2 {
        return Err(AppError::BadRequest("Le nom du personnage est trop court.".into()).into());
    }
    let appearance = merge_text(
        &current.appearance,
        "description",
        body.appearance.as_deref(),
    );
    let appearance = merge_text(&appearance, "wardrobe", body.wardrobe.as_deref());
    let appearance = merge_text(&appearance, "theme", body.theme.as_deref());
    let identity = merge_text(
        &current.identity,
        "personality",
        body.personality.as_deref(),
    );
    let identity = merge_text(&identity, "role", body.role.as_deref());
    let voice = merge_text(&current.voice, "description", body.voice.as_deref());
    let rows: Vec<Character> = state
        .supabase
        .update(
            &token,
            "characters",
            &eq("id", id),
            json!({
                "name": name,
                "appearance": appearance,
                "identity": identity,
                "voice": voice,
                "updated_at": chrono::Utc::now()
            }),
        )
        .await?;
    rows.into_iter()
        .next()
        .map(Json)
        .ok_or_else(|| AppError::NotFound("Personnage introuvable".into()).into())
}

pub async fn delete_character(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<Value>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let current = load_character(&state, &token, id).await?;
    require_workspace_editor(&state, &token, user.id, current.workspace_id).await?;
    let _: Vec<Value> = state
        .supabase
        .delete(&token, "series_characters", &eq("character_id", id))
        .await
        .unwrap_or_default();
    let _: Vec<Character> = state
        .supabase
        .delete(&token, "characters", &eq("id", id))
        .await?;
    Ok(Json(json!({ "ok": true })))
}

pub async fn regenerate_portrait(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    body: Option<Json<CreateCharacterRequest>>,
) -> Result<Json<Character>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let character = load_character(&state, &token, id).await?;
    require_workspace_editor(&state, &token, user.id, character.workspace_id).await?;
    let request = body
        .map(|Json(value)| value)
        .unwrap_or(CreateCharacterRequest {
            name: character.name.clone(),
            appearance: character
                .appearance
                .get("description")
                .and_then(Value::as_str)
                .map(str::to_string),
            personality: None,
            wardrobe: None,
            voice: None,
            role: None,
            theme: character
                .appearance
                .get("theme")
                .and_then(Value::as_str)
                .map(str::to_string),
            source: character
                .appearance
                .get("source")
                .and_then(Value::as_str)
                .map(str::to_string),
            image_base64: None,
            image_mime: None,
            image_model: character
                .appearance
                .get("image_model")
                .and_then(Value::as_str)
                .map(str::to_string),
            generate_portrait: Some(true),
        });
    validate_character_image_fields(
        request.image_base64.as_deref(),
        request.image_mime.as_deref(),
    )?;
    if request.generate_portrait != Some(false) && !state.tickets.allow_portrait(user.id).await {
        return Err(
            AppError::Conflict("Trop de portraits. Réessaie dans une minute.".into()).into(),
        );
    }
    let bg_state = state.clone();
    let bg_token = token.clone();
    let bg_user_id = user.id;
    let bg_character = character.clone();
    tokio::spawn(async move {
        if let Err(err) =
            finalize_portrait(&bg_state, &bg_token, bg_user_id, bg_character, &request).await
        {
            tracing::error!("portrait regeneration failed: {err:?}");
        }
    });
    Ok(Json(character))
}

pub async fn insert_character(
    state: &AppState,
    token: &str,
    workspace_id: Uuid,
    body: &CreateCharacterRequest,
) -> Result<Character, AppError> {
    if body.name.trim().len() < 2 {
        return Err(AppError::BadRequest(
            "Le nom du personnage est trop court.".into(),
        ));
    }
    if body.appearance.as_deref().unwrap_or("").trim().len() < 2 {
        return Err(AppError::BadRequest(
            "La description du personnage est obligatoire.".into(),
        ));
    }
    validate_character_image_fields(body.image_base64.as_deref(), body.image_mime.as_deref())?;
    let source = if body.image_base64.as_deref().unwrap_or("").trim().is_empty() {
        "description"
    } else {
        "upload"
    };
    let rows: Vec<Character> = state
        .supabase
        .insert(
            token,
            "characters",
            json!({
                "workspace_id": workspace_id,
                "name": body.name.trim(),
                "identity": {
                    "personality": body.personality.clone().unwrap_or_default(),
                    "role": body.role.clone().unwrap_or_default()
                },
                "appearance": {
                    "description": body.appearance.clone().unwrap_or_default().trim().to_string(),
                    "wardrobe": body.wardrobe.clone().unwrap_or_default(),
                    "theme": body.theme.clone().unwrap_or_else(|| "realistic".into()),
                    "source": source,
                    "image_model": normalize_image_model(body.image_model.as_deref())
                },
                "voice": { "description": body.voice.clone().unwrap_or_default() }
            }),
        )
        .await?;
    rows.into_iter()
        .next()
        .ok_or_else(|| AppError::Other(anyhow::anyhow!("character insert failed")))
}

pub async fn finalize_portrait(
    state: &AppState,
    token: &str,
    user_id: Uuid,
    character: Character,
    body: &CreateCharacterRequest,
) -> Result<Character, AppError> {
    if body.generate_portrait == Some(false) {
        return Ok(character);
    }
    require_workspace_editor(state, token, user_id, character.workspace_id).await?;
    let source = normalize_source(
        body.source
            .as_deref()
            .or_else(|| character.appearance.get("source").and_then(Value::as_str)),
    );
    let storage = LocalStorage::new(&state.config).map_err(AppError::from)?;
    let key = format!(
        "{}/characters/{}/portrait.jpg",
        character.workspace_id, character.id
    );
    let output = storage.ensure_parent(&key).map_err(AppError::from)?;
    if matches!(source, "photo" | "upload") {
        let bytes = decode_image(body.image_base64.as_deref().unwrap_or(""))?;
        let raw_key = format!(
            "{}/characters/{}/source.bin",
            character.workspace_id, character.id
        );
        let raw_path = storage.ensure_parent(&raw_key).map_err(AppError::from)?;
        tokio::fs::write(&raw_path, &bytes)
            .await
            .map_err(|e| AppError::Other(e.into()))?;
        normalize_reference_portrait(&state.config.ffmpeg_path, &raw_path, &output)
            .await
            .map_err(AppError::from)?;
    } else {
        let description = body
            .appearance
            .clone()
            .or_else(|| {
                character
                    .appearance
                    .get("description")
                    .and_then(Value::as_str)
                    .map(str::to_string)
            })
            .unwrap_or_default();
        let theme = body
            .theme
            .clone()
            .or_else(|| {
                character
                    .appearance
                    .get("theme")
                    .and_then(Value::as_str)
                    .map(str::to_string)
            })
            .unwrap_or_else(|| "realistic".into());
        let theme_image = theme_image_path(&theme);
        let render_theme = allowed_theme_name(&theme).unwrap_or("realistic");
        render_description_portrait(
            &state.config.ffmpeg_path,
            &output,
            &character.name,
            &description,
            render_theme,
            theme_image.as_deref(),
        )
        .await
        .map_err(AppError::from)?;
    }

    let mime = "image/jpeg".to_string();
    let write_token = write_token(state, token);
    let assets: Vec<Value> = state
        .supabase
        .insert(
            write_token,
            "assets",
            json!({
                "workspace_id": character.workspace_id,
                "kind": "reference",
                "role": "source",
                "storage_provider": storage.provider_name(),
                "storage_key": key,
                "mime_type": mime,
                "width": 1080,
                "height": 1440,
                "metadata": { "character_id": character.id, "source": source }
            }),
        )
        .await?;
    let asset_id = assets
        .first()
        .and_then(|asset| asset.get("id"))
        .and_then(Value::as_str)
        .ok_or_else(|| AppError::Other(anyhow::anyhow!("portrait asset insert failed")))?;
    let rows: Vec<Character> = state
        .supabase
        .update(
            token,
            "characters",
            &eq("id", character.id),
            json!({
                "reference_asset_id": asset_id,
                "updated_at": chrono::Utc::now()
            }),
        )
        .await?;
    rows.into_iter()
        .next()
        .ok_or_else(|| AppError::NotFound("Personnage introuvable".into()))
}

async fn load_character(state: &AppState, token: &str, id: Uuid) -> Result<Character, AppError> {
    let rows: Vec<Character> = state
        .supabase
        .select(
            token,
            "characters",
            &format!("{}&{}", select_all(), eq("id", id)),
        )
        .await?;
    rows.into_iter()
        .next()
        .ok_or_else(|| AppError::NotFound("Personnage introuvable".into()))
}

fn merge_text(current: &Value, key: &str, next: Option<&str>) -> Value {
    let mut object = current.as_object().cloned().unwrap_or_default();
    if let Some(value) = next {
        object.insert(key.to_string(), json!(value));
    }
    Value::Object(object)
}

fn write_token<'a>(state: &'a AppState, user_token: &'a str) -> &'a str {
    state
        .supabase
        .service_token()
        .filter(|token| !token.is_empty())
        .unwrap_or(user_token)
}

fn allowed_theme_name(theme: &str) -> Option<&'static str> {
    let theme = theme.trim();
    if theme.is_empty()
        || theme.contains('/')
        || theme.contains('\\')
        || theme.contains("..")
        || theme.contains('\0')
        || std::path::Path::new(theme)
            .components()
            .any(|component| !matches!(component, std::path::Component::Normal(_)))
        || std::path::Path::new(theme).components().count() != 1
    {
        return None;
    }
    match theme {
        "fruit" => Some("fruit"),
        "anime" => Some("anime"),
        "horror" => Some("horror"),
        "clay" => Some("clay"),
        "animals" => Some("animals"),
        "objects" => Some("objects"),
        "micro-drama" => Some("micro-drama"),
        "pov" => Some("pov"),
        "vlog" => Some("vlog"),
        "explainer" => Some("explainer"),
        "custom" => Some("custom"),
        "realistic" => Some("realistic"),
        _ => None,
    }
}

fn theme_image_path(theme: &str) -> Option<std::path::PathBuf> {
    let theme = allowed_theme_name(theme)?;
    let file = format!("{theme}.jpg");
    let candidates = [
        std::path::PathBuf::from("../frontend/public/themes").join(&file),
        std::path::PathBuf::from("frontend/public/themes").join(&file),
        std::path::PathBuf::from("public/themes").join(&file),
    ];
    candidates.into_iter().find(|path| path.exists())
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

fn normalize_source(source: Option<&str>) -> &'static str {
    match source.unwrap_or("description") {
        "photo" => "photo",
        "upload" => "upload",
        "preset" => "preset",
        _ => "description",
    }
}

fn validate_character_image_fields(raw: Option<&str>, mime: Option<&str>) -> Result<(), AppError> {
    if let Some(raw) = raw.map(str::trim).filter(|value| !value.is_empty()) {
        validate_character_image(raw, mime)?;
    }
    Ok(())
}

fn validate_character_image(raw: &str, kind: Option<&str>) -> Result<Vec<u8>, AppError> {
    if let Some(kind) = kind.map(str::trim).filter(|value| !value.is_empty()) {
        let lowered = kind.to_ascii_lowercase();
        if !matches!(
            lowered.as_str(),
            "image/jpeg" | "image/jpg" | "image/png" | "image/gif" | "image/webp"
        ) {
            return Err(AppError::BadRequest(
                "Le type du fichier joint n'est pas une image prise en charge.".into(),
            ));
        }
    }
    let payload = raw.split(',').next_back().unwrap_or(raw).trim();
    if payload.len() > 3_400_000 {
        return Err(AppError::BadRequest("L'image est trop lourde.".into()));
    }
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(payload)
        .map_err(|_| AppError::BadRequest("Image illisible.".into()))?;
    if bytes.len() > 2_500_000 {
        return Err(AppError::BadRequest("L'image est trop lourde.".into()));
    }
    if bytes.is_empty() {
        return Err(AppError::BadRequest("Image vide.".into()));
    }
    let sniffed = sniff_image_mime(&bytes).ok_or_else(|| {
        AppError::BadRequest("Le fichier n'est pas une image prise en charge.".into())
    })?;
    if let Some(kind) = kind.map(str::trim).filter(|value| !value.is_empty()) {
        let lowered = kind.to_ascii_lowercase();
        let declared = if lowered == "image/jpg" {
            "image/jpeg"
        } else {
            lowered.as_str()
        };
        if declared != sniffed {
            return Err(AppError::BadRequest(
                "Le type déclaré ne correspond pas à l'image.".into(),
            ));
        }
    }
    Ok(bytes)
}

fn decode_image(raw: &str) -> Result<Vec<u8>, AppError> {
    validate_character_image(raw, None)
}

fn sniff_image_mime(bytes: &[u8]) -> Option<&'static str> {
    if bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
        Some("image/jpeg")
    } else if bytes.len() >= 8
        && bytes.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A])
    {
        Some("image/png")
    } else if bytes.len() >= 6 && (bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a")) {
        Some("image/gif")
    } else if bytes.len() >= 12 && bytes.starts_with(b"RIFF") && &bytes[8..12] == b"WEBP" {
        Some("image/webp")
    } else {
        None
    }
}
