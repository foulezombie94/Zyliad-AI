use crate::editor::disk_fallback as editor_disk;
use crate::editor::validate::{
    classify_upload, editor_write_token, max_bytes_for_kind, mime_for_ext, sanitize_ext,
};
use crate::routes::{auth, require_workspace_editor, workspace_for, ApiError};
use crate::state::AppState;
use axum::body::Body;
use axum::extract::{Multipart, Path, Query, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::Response;
use axum::Json;
use serde_json::json;
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use tokio::io::{AsyncReadExt, AsyncSeekExt, AsyncWriteExt};
use tokio::sync::Mutex as AsyncMutex;
use uuid::Uuid;
use zyliad_core::error::AppError;
use zyliad_core::supabase::{eq, select_all, Supabase};
use zyliad_media::editor_runtime::{sniff_media, temp_upload_path, EditorUploadRow};

const VIDEO_MAX: u64 = 80 * 1024 * 1024;
const MAX_UPLOADS_PER_WORKSPACE: usize = 80;
const MAX_UPLOAD_BYTES_PER_WORKSPACE: i64 = 512 * 1024 * 1024;
const UPLOAD_RATE_WINDOW: Duration = Duration::from_secs(60);
const UPLOAD_RATE_MAX: usize = 12;
const SNIFF_PREFIX_MAX: usize = 8 * 1024 * 1024;
const RESERVE_QUOTA_RPC: &str = "reserve_editor_upload_quota";
const RELEASE_QUOTA_RPC: &str = "release_editor_upload_quota";

fn upload_rate_log() -> &'static Mutex<HashMap<Uuid, Vec<Instant>>> {
    static LOG: OnceLock<Mutex<HashMap<Uuid, Vec<Instant>>>> = OnceLock::new();
    LOG.get_or_init(|| Mutex::new(HashMap::new()))
}

fn enforce_upload_rate(user_id: Uuid) -> Result<(), AppError> {
    let now = Instant::now();
    let mut log = upload_rate_log()
        .lock()
        .unwrap_or_else(|err| err.into_inner());
    let stamps = log.entry(user_id).or_default();
    stamps.retain(|stamp| now.duration_since(*stamp) < UPLOAD_RATE_WINDOW);
    if stamps.len() >= UPLOAD_RATE_MAX {
        return Err(AppError::BadRequest(
            "Trop de téléversements. Réessaie dans un instant.".into(),
        ));
    }
    stamps.push(now);
    Ok(())
}

async fn workspace_upload_usage(
    state: &AppState,
    token: &str,
    workspace_id: Uuid,
) -> Result<(usize, i64), ApiError> {
    let mut seen = HashSet::new();
    let mut count = 0usize;
    let mut bytes = 0i64;
    match state
        .supabase
        .select::<EditorUploadRow>(
            token,
            "editor_uploads",
            &format!("{}&{}", select_all(), eq("workspace_id", workspace_id)),
        )
        .await
    {
        Ok(rows) => {
            for row in rows {
                if row.workspace_id != workspace_id {
                    continue;
                }
                if seen.insert(row.id) {
                    count += 1;
                    bytes = bytes.saturating_add(row.size_bytes.max(0));
                }
            }
        }
        Err(err) if editor_disk::missing_schema(&err.to_string()) => {}
        Err(err) => return Err(err.into()),
    }
    // Fail closed: a disk listing error must not under-count fallback uploads.
    let disk_rows = editor_disk::list_uploads(&state.config)
        .await
        .map_err(|_| AppError::BadRequest("Impossible de vérifier le quota de stockage.".into()))?;
    for row in disk_rows {
        if row.workspace_id != workspace_id {
            continue;
        }
        if seen.insert(row.id) {
            count += 1;
            bytes = bytes.saturating_add(row.size_bytes.max(0));
        }
    }
    Ok((count, bytes))
}

/// In-process pending uploads. Combined with a per-workspace lock this closes
/// the check-then-act race inside one API process. Multi-instance deployments
/// still need the additive DB reservation in `backend/supabase/upload_quota.sql`.
#[derive(Default)]
struct PendingQuota {
    count: usize,
    bytes: i64,
}

fn pending_quota() -> &'static Mutex<HashMap<Uuid, PendingQuota>> {
    static PENDING: OnceLock<Mutex<HashMap<Uuid, PendingQuota>>> = OnceLock::new();
    PENDING.get_or_init(|| Mutex::new(HashMap::new()))
}

fn workspace_quota_locks() -> &'static Mutex<HashMap<Uuid, Arc<AsyncMutex<()>>>> {
    static LOCKS: OnceLock<Mutex<HashMap<Uuid, Arc<AsyncMutex<()>>>>> = OnceLock::new();
    LOCKS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn workspace_quota_lock(workspace_id: Uuid) -> Arc<AsyncMutex<()>> {
    let mut locks = workspace_quota_locks()
        .lock()
        .unwrap_or_else(|err| err.into_inner());
    locks
        .entry(workspace_id)
        .or_insert_with(|| Arc::new(AsyncMutex::new(())))
        .clone()
}

fn pending_usage(workspace_id: Uuid) -> (usize, i64) {
    let pending = pending_quota()
        .lock()
        .unwrap_or_else(|err| err.into_inner());
    pending
        .get(&workspace_id)
        .map(|entry| (entry.count, entry.bytes))
        .unwrap_or((0, 0))
}

fn add_pending(workspace_id: Uuid, bytes: i64) {
    let mut pending = pending_quota()
        .lock()
        .unwrap_or_else(|err| err.into_inner());
    let entry = pending.entry(workspace_id).or_default();
    entry.count = entry.count.saturating_add(1);
    entry.bytes = entry.bytes.saturating_add(bytes.max(0));
}

fn release_pending(workspace_id: Uuid, bytes: i64) {
    let mut pending = pending_quota()
        .lock()
        .unwrap_or_else(|err| err.into_inner());
    if let Some(entry) = pending.get_mut(&workspace_id) {
        entry.count = entry.count.saturating_sub(1);
        entry.bytes = entry.bytes.saturating_sub(bytes.max(0));
        if entry.count == 0 {
            pending.remove(&workspace_id);
        }
    }
}

fn quota_would_exceed(count: usize, bytes: i64, incoming_bytes: u64) -> Option<AppError> {
    if count >= MAX_UPLOADS_PER_WORKSPACE {
        return Some(AppError::BadRequest("Quota de fichiers atteint.".into()));
    }
    let next_bytes = bytes.saturating_add(incoming_bytes as i64);
    if next_bytes > MAX_UPLOAD_BYTES_PER_WORKSPACE {
        return Some(AppError::BadRequest("Quota de stockage atteint.".into()));
    }
    None
}

struct QuotaHold {
    workspace_id: Uuid,
    bytes: i64,
    in_process: bool,
    reservation_id: Option<Uuid>,
    supabase: Option<Supabase>,
    service_token: Option<String>,
}

impl QuotaHold {
    async fn finalize(&mut self) {
        if self.in_process {
            release_pending(self.workspace_id, self.bytes);
            self.in_process = false;
        }
        if let Some(reservation_id) = self.reservation_id.take() {
            if let (Some(supabase), Some(token)) = (&self.supabase, &self.service_token) {
                let _ = release_quota_rpc(supabase, token, reservation_id).await;
            }
        }
    }
}

impl Drop for QuotaHold {
    fn drop(&mut self) {
        if self.in_process {
            release_pending(self.workspace_id, self.bytes);
            self.in_process = false;
        }
        if let (Some(reservation_id), Some(supabase), Some(token)) = (
            self.reservation_id.take(),
            self.supabase.clone(),
            self.service_token.clone(),
        ) {
            if let Ok(handle) = tokio::runtime::Handle::try_current() {
                handle.spawn(async move {
                    let _ = release_quota_rpc(&supabase, &token, reservation_id).await;
                });
            }
        }
    }
}

fn quota_rpc_missing(err: &AppError) -> bool {
    if matches!(err, AppError::NotFound(_)) {
        return true;
    }
    let text = err.to_string().to_ascii_lowercase();
    text.contains("pgrst202")
        || text.contains("42883")
        || text.contains("could not find the function")
        || text.contains(RESERVE_QUOTA_RPC)
        || text.contains(RELEASE_QUOTA_RPC)
}

fn service_token_available(token: Option<&str>) -> Option<&str> {
    token.filter(|value| !value.is_empty())
}

async fn reserve_quota_rpc(
    supabase: &Supabase,
    service_token: &str,
    workspace_id: Uuid,
    reservation_id: Uuid,
    user_id: Uuid,
    size_bytes: i64,
) -> Result<bool, AppError> {
    supabase
        .rpc::<bool>(
            service_token,
            RESERVE_QUOTA_RPC,
            json!({
                "p_workspace_id": workspace_id,
                "p_reservation_id": reservation_id,
                "p_user_id": user_id,
                "p_size_bytes": size_bytes
            }),
        )
        .await
}

async fn release_quota_rpc(
    supabase: &Supabase,
    service_token: &str,
    reservation_id: Uuid,
) -> Result<(), AppError> {
    match supabase
        .rpc::<serde_json::Value>(
            service_token,
            RELEASE_QUOTA_RPC,
            json!({ "p_reservation_id": reservation_id }),
        )
        .await
    {
        Ok(_) => Ok(()),
        Err(err) if quota_rpc_missing(&err) => Ok(()),
        Err(err) => {
            // Void RPCs can succeed with an empty body that fails JSON parse.
            if err.to_string().contains("Supabase response invalid") {
                Ok(())
            } else {
                Err(err)
            }
        }
    }
}

fn synchsafe_u32(bytes: &[u8]) -> Option<u32> {
    if bytes.len() < 4 || bytes.iter().take(4).any(|byte| byte & 0x80 != 0) {
        return None;
    }
    Some(
        ((bytes[0] as u32) << 21)
            | ((bytes[1] as u32) << 14)
            | ((bytes[2] as u32) << 7)
            | (bytes[3] as u32),
    )
}

fn id3v2_audio_offset(bytes: &[u8]) -> Option<usize> {
    if bytes.len() < 10 || !bytes.starts_with(b"ID3") {
        return None;
    }
    let major = bytes[3];
    if !(2..=4).contains(&major) {
        return None;
    }
    let flags = bytes[5];
    let size = synchsafe_u32(&bytes[6..10])? as usize;
    let mut offset = 10usize.checked_add(size)?;
    if major == 4 && flags & 0x10 != 0 {
        offset = offset.checked_add(10)?;
    }
    Some(offset)
}

async fn read_sniff_prefix(path: &PathBuf) -> Result<Vec<u8>, ApiError> {
    let mut file = tokio::fs::File::open(path)
        .await
        .map_err(|err| AppError::Other(err.into()))?;
    let mut header = [0u8; 10];
    let read = file
        .read(&mut header)
        .await
        .map_err(|err| AppError::Other(err.into()))?;
    if read == 0 {
        return Ok(Vec::new());
    }
    let mut need = read.max(32);
    if header.starts_with(b"ID3") && read >= 10 {
        need = id3v2_audio_offset(&header)
            .map(|offset| offset.saturating_add(16))
            .unwrap_or(read);
    }
    if need > SNIFF_PREFIX_MAX {
        return Err(AppError::BadRequest(
            "Le contenu du fichier ne correspond pas à un média accepté.".into(),
        )
        .into());
    }
    file.seek(std::io::SeekFrom::Start(0))
        .await
        .map_err(|err| AppError::Other(err.into()))?;
    let mut buf = vec![0u8; need];
    let filled = file
        .read(&mut buf)
        .await
        .map_err(|err| AppError::Other(err.into()))?;
    buf.truncate(filled);
    Ok(buf)
}

async fn enforce_upload_quota(
    state: &AppState,
    token: &str,
    workspace_id: Uuid,
    incoming_bytes: u64,
) -> Result<(), ApiError> {
    let lock = workspace_quota_lock(workspace_id);
    let _guard = lock.lock().await;
    let (count, bytes) = workspace_upload_usage(state, token, workspace_id).await?;
    let (pending_count, pending_bytes) = pending_usage(workspace_id);
    if let Some(err) = quota_would_exceed(
        count.saturating_add(pending_count),
        bytes.saturating_add(pending_bytes),
        incoming_bytes,
    ) {
        return Err(err.into());
    }
    Ok(())
}

async fn reserve_upload_quota(
    state: &AppState,
    token: &str,
    user_id: Uuid,
    workspace_id: Uuid,
    reservation_id: Uuid,
    incoming_bytes: u64,
) -> Result<QuotaHold, ApiError> {
    let lock = workspace_quota_lock(workspace_id);
    let _guard = lock.lock().await;
    let (count, bytes) = workspace_upload_usage(state, token, workspace_id).await?;
    let (pending_count, pending_bytes) = pending_usage(workspace_id);
    if let Some(err) = quota_would_exceed(
        count.saturating_add(pending_count),
        bytes.saturating_add(pending_bytes),
        incoming_bytes,
    ) {
        return Err(err.into());
    }

    let mut reservation = None;
    if let Some(service_token) = service_token_available(state.supabase.service_token()) {
        match reserve_quota_rpc(
            &state.supabase,
            service_token,
            workspace_id,
            reservation_id,
            user_id,
            incoming_bytes as i64,
        )
        .await
        {
            Ok(true) => reservation = Some(reservation_id),
            Ok(false) => {
                return Err(AppError::BadRequest(
                    "Impossible de vérifier le quota de stockage.".into(),
                )
                .into());
            }
            Err(err) if quota_rpc_missing(&err) => {}
            Err(_) => {
                return Err(AppError::BadRequest(
                    "Impossible de vérifier le quota de stockage.".into(),
                )
                .into());
            }
        }
    }

    add_pending(workspace_id, incoming_bytes as i64);
    Ok(QuotaHold {
        workspace_id,
        bytes: incoming_bytes as i64,
        in_process: true,
        reservation_id: reservation,
        supabase: reservation.map(|_| state.supabase.clone()),
        service_token: reservation.and_then(|_| {
            service_token_available(state.supabase.service_token()).map(ToOwned::to_owned)
        }),
    })
}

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
    require_workspace_editor(&state, &token, user.id, workspace.id).await?;
    enforce_upload_rate(user.id)?;
    enforce_upload_quota(&state, &token, workspace.id, 0).await?;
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
                        if header_bytes.starts_with(b"ID3") {
                            kind_max = Some(max_bytes_for_kind("audio"));
                        } else if header_bytes.len() >= 32 {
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

    let sniff_bytes = match read_sniff_prefix(&temp).await {
        Ok(bytes) if !bytes.is_empty() => bytes,
        Ok(_) => header_bytes.clone(),
        Err(err) => {
            discard_temp(&temp).await;
            return Err(err);
        }
    };
    let classified = classify_upload(&kind, &sniff_bytes);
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
    let mut quota_hold =
        match reserve_upload_quota(&state, &token, user.id, workspace.id, id, size).await {
            Ok(hold) => hold,
            Err(err) => {
                discard_temp(&temp).await;
                return Err(err);
            }
        };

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
        quota_hold.finalize().await;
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

    quota_hold.finalize().await;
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

#[cfg(test)]
mod tests {
    use super::{
        add_pending, id3v2_audio_offset, pending_usage, quota_rpc_missing, quota_would_exceed,
        release_pending, service_token_available, MAX_UPLOADS_PER_WORKSPACE,
        MAX_UPLOAD_BYTES_PER_WORKSPACE,
    };
    use uuid::Uuid;
    use zyliad_core::error::AppError;

    #[test]
    fn quota_limits_stay_at_eighty_files_and_512_mib() {
        assert_eq!(MAX_UPLOADS_PER_WORKSPACE, 80);
        assert_eq!(MAX_UPLOAD_BYTES_PER_WORKSPACE, 512 * 1024 * 1024);
        assert!(quota_would_exceed(79, 0, 1).is_none());
        assert!(quota_would_exceed(80, 0, 1).is_some());
        assert!(quota_would_exceed(0, MAX_UPLOAD_BYTES_PER_WORKSPACE, 1).is_some());
        assert!(quota_would_exceed(0, MAX_UPLOAD_BYTES_PER_WORKSPACE - 1, 1).is_none());
    }

    #[test]
    fn pending_reservation_counts_toward_quota() {
        let workspace = Uuid::new_v4();
        add_pending(workspace, 1024);
        let (count, bytes) = pending_usage(workspace);
        assert_eq!(count, 1);
        assert_eq!(bytes, 1024);
        assert!(quota_would_exceed(79 + count, bytes, 1).is_some());
        release_pending(workspace, 1024);
        assert_eq!(pending_usage(workspace), (0, 0));
    }

    #[test]
    fn quota_rpc_missing_falls_back_to_in_process() {
        assert!(service_token_available(None).is_none());
        assert!(service_token_available(Some("")).is_none());
        assert_eq!(service_token_available(Some("service")), Some("service"));
        assert!(quota_rpc_missing(&AppError::NotFound("Not found.".into())));
        assert!(quota_rpc_missing(&AppError::BadRequest(
            "Could not find the function public.reserve_editor_upload_quota".into(),
        )));
        assert!(quota_rpc_missing(&AppError::Other(anyhow::anyhow!(
            "PGRST202"
        ))));
        assert!(!quota_rpc_missing(&AppError::BadRequest(
            "Supabase request failed.".into(),
        )));
        assert!(!quota_rpc_missing(&AppError::Unauthorized(
            "Session invalide.".into()
        )));
    }

    #[test]
    fn id3_prefix_exposes_audio_offset_for_sniff() {
        let mut header = b"ID3\x03\x00\x00".to_vec();
        header.extend_from_slice(&[0x00, 0x00, 0x00, 0x04]);
        header.extend_from_slice(&[0x00, 0x00, 0x00, 0x00]);
        assert_eq!(id3v2_audio_offset(&header), Some(14));
    }
}
