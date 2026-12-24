use crate::editor::disk_fallback as editor_disk;
use crate::editor::validate::{sanitize_key, validate_document};
use crate::routes::{auth, require_workspace_editor, workspace_for, ApiError};
use crate::state::AppState;
use axum::extract::{Path, State};
use axum::http::HeaderMap;
use axum::Json;
use serde::Deserialize;
use serde_json::json;
use std::sync::Arc;
use zyliad_core::error::AppError;
use zyliad_core::supabase::{eq, select_all};

#[derive(Debug, Deserialize)]
pub struct SaveDocRequest {
    pub key: String,
    pub document: serde_json::Value,
}

pub async fn save_document(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<SaveDocRequest>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let workspace = workspace_for(&state, &token, user.id).await?;
    require_workspace_editor(&state, &token, user.id, workspace.id).await?;
    let write_token = state
        .supabase
        .service_token()
        .filter(|value| !value.is_empty())
        .unwrap_or(token.as_str());
    let key = sanitize_key(&body.key)?;
    validate_document(&body.document)?;
    let existing = match state
        .supabase
        .select::<serde_json::Value>(
            &token,
            "editor_docs",
            &format!(
                "{}&{}&{}",
                select_all(),
                eq("workspace_id", workspace.id),
                eq("key", &key)
            ),
        )
        .await
    {
        Ok(rows) => rows,
        Err(err) if editor_disk::missing_schema(&err.to_string()) => {
            editor_disk::write_json(
                &editor_disk::doc_path(&state.config, workspace.id, &key),
                &body.document,
            )
            .await
            .map_err(AppError::from)?;
            return Ok(Json(json!({ "ok": true })));
        }
        Err(err) => return Err(err.into()),
    };
    if existing.is_empty() {
        state
            .supabase
            .insert::<serde_json::Value>(
                write_token,
                "editor_docs",
                json!({
                    "workspace_id": workspace.id,
                    "key": key,
                    "document": body.document,
                    "updated_at": chrono::Utc::now()
                }),
            )
            .await?;
    } else {
        state
            .supabase
            .update::<serde_json::Value>(
                write_token,
                "editor_docs",
                &format!("{}&{}", eq("workspace_id", workspace.id), eq("key", &key)),
                json!({
                    "document": body.document,
                    "updated_at": chrono::Utc::now()
                }),
            )
            .await?;
    }
    Ok(Json(json!({ "ok": true })))
}

pub async fn load_document(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(key): Path<String>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let workspace = workspace_for(&state, &token, user.id).await?;
    let key = sanitize_key(&key)?;
    match state
        .supabase
        .select::<serde_json::Value>(
            &token,
            "editor_docs",
            &format!(
                "{}&{}&{}",
                select_all(),
                eq("workspace_id", workspace.id),
                eq("key", &key)
            ),
        )
        .await
    {
        Ok(rows) => {
            let row = rows
                .into_iter()
                .next()
                .ok_or_else(|| AppError::NotFound("Montage introuvable.".into()))?;
            Ok(Json(row.get("document").cloned().unwrap_or(row)))
        }
        Err(err) if editor_disk::missing_schema(&err.to_string()) => {
            let path = editor_disk::doc_path(&state.config, workspace.id, &key);
            let bytes = tokio::fs::read(&path)
                .await
                .map_err(|_| AppError::NotFound("Montage introuvable.".into()))?;
            let document = serde_json::from_slice(&bytes).map_err(|e| AppError::Other(e.into()))?;
            Ok(Json(document))
        }
        Err(err) => Err(err.into()),
    }
}
