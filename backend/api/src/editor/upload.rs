use crate::editor::disk_fallback as editor_disk;
use crate::editor::validate::{
    classify_upload, editor_write_token, max_bytes_for_kind, mime_for_ext, sanitize_ext,
};
use crate::routes::{auth, workspace_for, ApiError};
use crate::state::AppState;
use axum::body::Body;
use axum::extract::{Multipart, Path, Query, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::Response;
use axum::Json;
use serde_json::json;
use std::path::PathBuf;
use std::sync::Arc;
use tokio::io::AsyncWriteExt;
use uuid::Uuid;
use zyliad_core::error::AppError;
use zyliad_core::supabase::{eq, select_all};
use zyliad_media::editor_runtime::{sniff_media, temp_upload_path, EditorUploadRow};

const VIDEO_MAX: u64 = 80 * 1024 * 1024;

async fn discard_temp(temp: &PathBuf) {
    let _ = tokio::fs::remove_file(temp).await;
}

fn too_large(max: u64) -> AppError {
    AppError::BadRequest(format!(
        "Fichier trop volumineux (max {} Mo).",
        max / (1024 * 1024)
    ))
}

pub async fn upload_media(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    mut multipart: Multipart,
) -> Result<Json<serde_json::Value>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let workspace = workspace_for(&state, &token, user.id).await?;
    let write_token = editor_write_token(state.supabase.service_token(), &token);
    let mut kind = String::from("media");
    let mut filename = String::from("upload.bin");
    let id = Uuid::new_v4();
    let temp = temp_upload_path(id);
    let mut wrote_file = false;
    let mut size = 0u64;
    let mut header_bytes = Vec::new();
    let mut kind_max: Option<u64> = None;

    let read_result: Result<(), ApiError> = async {
        while let Some(mut field) = multipart
            .next_field()
            .await
            .map_err(|err| AppError::BadRequest(err.to_string()))?
        {
            let name = field.name().unwrap_or("").to_string();
            if name == "kind" {
                kind = field
                    .text()
                    .await
                    .map_err(|err| AppError::BadRequest(err.to_string()))?;
                continue;
            }
            if name != "file" {
                continue;
            }
            filename = field.file_name().unwrap_or("upload.bin").to_string();
            let write_result: Result<(), ApiError> = async {
                let mut file = tokio::fs::File::create(&temp)
                    .await
                    .map_err(|err| AppError::Other(err.into()))?;
                while let Some(chunk) = field
                    .chunk()
                    .await
                    .map_err(|err| AppError::BadRequest(err.to_string()))?
                {
                    size += chunk.len() as u64;
                    if size > VIDEO_MAX {
                        return Err(too_large(VIDEO_MAX).into());
                    }
                    if header_bytes.len() < 32 {
                        let need = 32 - header_bytes.len();
                        header_bytes.extend_from_slice(&chunk[..chunk.len().min(need)]);
                        if header_bytes.len() >= 32 {
                            if let Some((sniff_kind, _)) = sniff_media(&header_bytes) {
                                kind_max = Some(max_bytes_for_kind(sniff_kind));
                            }
                        }
                    }
                    if let Some(max) = kind_max {
                        if size > max {
                            return Err(too_large(max).into());
                        }
                    }
                    file.write_all(&chunk)
                        .await
                        .map_err(|err| AppError::Other(err.into()))?;
                }
                file.flush()
                    .await
                    .map_err(|err| AppError::Other(err.into()))?;
                Ok(())
            }
            .await;
            if write_result.is_err() {
                discard_temp(&temp).await;
                return write_result;
            }
            wrote_file = true;
        }
        Ok(())
    }
    .await;

    if let Err(err) = read_result {
        discard_temp(&temp).await;
        return Err(err);
    }

    if !wrote_file || size == 0 {
        discard_temp(&temp).await;
        return Err(AppError::BadRequest("Fichier manquant.".into()).into());
    }

    let classified = classify_upload(&kind, &header_bytes);
    let (resolved_kind, ext) = match classified {
        Ok(value) => value,
        Err(err) => {
            discard_temp(&temp).await;
            return Err(err.into());
        }
    };
    let mime = mime_for_ext(ext).to_string();
    let max = max_bytes_for_kind(&resolved_kind);
    if size > max {
        discard_temp(&temp).await;
        return Err(too_large(max).into());
    }

    let storage_path = editor_disk::upload_object_key(workspace.id, id, ext);
    let upload_result = state
        .editor
        .runtime
        .upload_file(
            &state.config,
            &state.supabase,
            &token,
            &storage_path,
            &mime,
            &temp,
        )
        .await;
    if let Err(err) = upload_result {
        if state.supabase.service_token().is_some() {
            discard_temp(&temp).await;
            return Err(AppError::BadRequest(err.to_string()).into());
        }
        let dest = editor_disk::upload_file_path(&state.config, workspace.id, id, ext);
        if let Some(parent) = dest.parent() {
            if let Err(e) = tokio::fs::create_dir_all(parent).await {
                discard_temp(&temp).await;
                return Err(AppError::Other(e.into()).into());
            }
        }
        if let Err(e) = tokio::fs::copy(&temp, &dest).await {
            discard_temp(&temp).await;
            return Err(AppError::Other(e.into()).into());
        }
        discard_temp(&temp).await;
        if let Err(e) = editor_disk::write_json(
            &editor_disk::upload_meta_path(&state.config, id),
            &editor_disk::DiskUpload {
                id,
                workspace_id: workspace.id,
                user_id: user.id,
                kind: resolved_kind.clone(),
                mime: mime.clone(),
                filename: filename.clone(),
                ext: ext.to_string(),
                size_bytes: size as i64,
                storage_path: dest.to_string_lossy().to_string(),
            },
        )
        .await
        {
            return Err(AppError::from(e).into());
        }
        tracing::warn!("editor storage fallback after upload error: {err}");
        return Ok(Json(json!({
            "upload_id": id,
            "kind": resolved_kind,
            "mime": mime,
            "filename": filename,
            "size": size
        })));
    }
    discard_temp(&temp).await;

    if let Err(err) = state
        .supabase
        .insert::<EditorUploadRow>(
            write_token,
            "editor_uploads",
            json!({
                "id": id,
                "workspace_id": workspace.id,
                "user_id": user.id,
                "kind": resolved_kind,
                "mime": mime,
                "filename": filename,
                "ext": ext,
                "size_bytes": size,
                "storage_path": storage_path
            }),
        )
        .await
    {
        if !editor_disk::missing_schema(&err.to_string()) {
            let _ = state
                .editor
                .runtime
                .delete_object(&state.supabase, &token, &storage_path)
                .await;
            return Err(err.into());
        }
        editor_disk::write_json(
            &editor_disk::upload_meta_path(&state.config, id),
            &editor_disk::DiskUpload {
                id,
                workspace_id: workspace.id,
                user_id: user.id,
                kind: resolved_kind.clone(),
                mime: mime.clone(),
                filename: filename.clone(),
                ext: ext.to_string(),
                size_bytes: size as i64,
                storage_path: storage_path.clone(),
            },
        )
        .await
        .map_err(AppError::from)?;
    }

    Ok(Json(json!({
        "upload_id": id,
        "kind": resolved_kind,
        "mime": mime,
        "filename": filename,
        "size": size
    })))
}

async fn disk_upload_response(
    state: &AppState,
    token: &str,
    workspace_id: Uuid,
    user_id: Uuid,
    id: Uuid,
) -> Result<Option<Json<serde_json::Value>>, ApiError> {
    let meta_path = editor_disk::upload_meta_path(&state.config, id);
    if !meta_path.exists() {
        return Ok(None);
    }
    let meta = editor_disk::read_upload(&state.config, id)
        .await
        .map_err(|_| AppError::NotFound("Fichier introuvable.".into()))?;
    if meta.id != id || meta.workspace_id != workspace_id || meta.user_id != user_id {
        return Err(AppError::Forbidden("Fichier inaccessible.".into()).into());
    }
    sanitize_ext(&meta.ext)?;
    let _ = (state, token);
    Ok(Some(Json(json!({
        "url": serde_json::Value::Null,
        "file": true
    }))))
}

#[derive(serde::Deserialize)]
pub struct UploadFileQuery {
    ticket: Option<String>,
}

async fn serve_disk_or_storage_upload(
    state: &AppState,
    headers: &HeaderMap,
    token: &str,
    workspace_id: Uuid,
    user_id: Uuid,
    id: Uuid,
) -> Result<Response, ApiError> {
    let meta_path = editor_disk::upload_meta_path(&state.config, id);
    if meta_path.exists() {
        let meta = editor_disk::read_upload(&state.config, id)
            .await
            .map_err(|_| AppError::NotFound("Fichier introuvable.".into()))?;
        if meta.id != id || meta.workspace_id != workspace_id || meta.user_id != user_id {
            return Err(AppError::Forbidden("Fichier inaccessible.".into()).into());
        }
        let ext = sanitize_ext(&meta.ext)?;
        let path = editor_disk::upload_file_path(&state.config, workspace_id, id, ext);
        if let Some(confined) =
            editor_disk::confined_existing_file(&state.config.storage_dir, &path).await
        {
            return crate::http_range_stream::stream_file(&confined, &meta.mime, headers).await;
        }
        let object_key = editor_disk::upload_object_key(workspace_id, id, ext);
        let url = state
            .editor
            .runtime
            .signed_url(&state.supabase, token, &object_key, 60)
            .await
            .map_err(AppError::from)?;
        return Ok(Response::builder()
            .status(StatusCode::TEMPORARY_REDIRECT)
            .header(header::LOCATION, url)
            .body(Body::empty())
            .unwrap());
    }
    let rows: Vec<EditorUploadRow> = state
        .supabase
        .select(
            token,
            "editor_uploads",
            &format!("{}&{}", select_all(), eq("id", id)),
        )
        .await?;
    let upload = rows
        .into_iter()
        .next()
        .ok_or_else(|| AppError::NotFound("Fichier introuvable.".into()))?;
    if upload.id != id || upload.workspace_id != workspace_id || upload.user_id != user_id {
        return Err(AppError::Forbidden("Fichier inaccessible.".into()).into());
    }
    let ext = sanitize_ext(&upload.ext)?;
    let object_key = editor_disk::upload_object_key(workspace_id, id, ext);
    let url = state
        .editor
        .runtime
        .signed_url(&state.supabase, token, &object_key, 60)
        .await
        .map_err(AppError::from)?;
    Ok(Response::builder()
        .status(StatusCode::TEMPORARY_REDIRECT)
        .header(header::LOCATION, url)
        .body(Body::empty())
        .unwrap())
}

pub async fn upload_url(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let workspace = workspace_for(&state, &token, user.id).await?;
    match state
        .supabase
        .select::<EditorUploadRow>(
            &token,
            "editor_uploads",
            &format!("{}&{}", select_all(), eq("id", id)),
        )
        .await
    {
        Ok(rows) => {
            if let Some(upload) = rows.into_iter().next() {
                if upload.id != id
                    || upload.workspace_id != workspace.id
                    || upload.user_id != user.id
                {
                    return Err(AppError::Forbidden("Fichier inaccessible.".into()).into());
                }
                let ext = sanitize_ext(&upload.ext)?;
                let object_key = editor_disk::upload_object_key(workspace.id, id, ext);
                let url = state
                    .editor
                    .runtime
                    .signed_url(&state.supabase, &token, &object_key, 180)
                    .await
                    .map_err(AppError::from)?;
                return Ok(Json(json!({ "url": url, "expires_in": 180 })));
            }
            if let Some(response) =
                disk_upload_response(&state, &token, workspace.id, user.id, id).await?
            {
                return Ok(response);
            }
            Err(AppError::NotFound("Fichier introuvable.".into()).into())
        }
        Err(err) if editor_disk::missing_schema(&err.to_string()) => {
            if let Some(response) =
                disk_upload_response(&state, &token, workspace.id, user.id, id).await?
            {
                return Ok(response);
            }
            Err(AppError::NotFound("Fichier introuvable.".into()).into())
        }
        Err(err) => {
            if let Some(response) =
                disk_upload_response(&state, &token, workspace.id, user.id, id).await?
            {
                return Ok(response);
            }
            Err(err.into())
        }
    }
}

pub async fn upload_file(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<UploadFileQuery>,
    Path(id): Path<Uuid>,
) -> Result<Response, ApiError> {
    if let Some(ticket) = query.ticket.as_deref() {
        let ticket = state
            .tickets
            .redeem_editor(ticket, id)
            .await
            .ok_or_else(|| AppError::Unauthorized("Ticket de lecture invalide.".into()))?;
        return serve_disk_or_storage_upload(
            &state,
            &headers,
            &ticket.access_token,
            ticket.workspace_id,
            ticket.user_id,
            id,
        )
        .await;
    }
    let (token, user) = auth(&state, &headers).await?;
    let workspace = workspace_for(&state, &token, user.id).await?;
    serve_disk_or_storage_upload(&state, &headers, &token, workspace.id, user.id, id).await
}
