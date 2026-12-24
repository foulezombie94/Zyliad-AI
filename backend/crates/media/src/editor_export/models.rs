use serde::{Deserialize, Serialize};
use uuid::Uuid;

pub const EDITOR_BUCKET: &str = "editor";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EditorUploadRow {
    pub id: Uuid,
    pub workspace_id: Uuid,
    pub user_id: Uuid,
    pub kind: String,
    pub mime: String,
    pub filename: String,
    pub ext: String,
    pub size_bytes: i64,
    pub storage_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EditorJobRow {
    pub id: Uuid,
    pub user_id: Uuid,
    pub workspace_id: Uuid,
    pub generation_id: Option<Uuid>,
    pub project_id: Option<Uuid>,
    pub status: String,
    pub progress: f32,
    pub elapsed_ms: i64,
    pub error: Option<String>,
    pub timeline: serde_json::Value,
    #[serde(default)]
    pub staged_sources: serde_json::Value,
    pub output_path: Option<String>,
    pub asset_id: Option<Uuid>,
    pub duration_seconds: Option<f64>,
    pub attempts: i32,
    pub max_attempts: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StagedSource {
    pub asset_id: String,
    pub storage_path: String,
    pub kind: String,
}
