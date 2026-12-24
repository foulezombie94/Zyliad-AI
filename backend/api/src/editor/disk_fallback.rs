use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use uuid::Uuid;
use zyliad_core::config::Config;
use zyliad_media::editor_runtime::EditorJobRow;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiskUpload {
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

fn root(config: &Config) -> PathBuf {
    config.storage_dir.join("editor-state")
}

pub fn job_path(config: &Config, id: Uuid) -> PathBuf {
    root(config).join("jobs").join(format!("{id}.json"))
}

pub fn upload_meta_path(config: &Config, id: Uuid) -> PathBuf {
    root(config).join("uploads").join(format!("{id}.json"))
}

pub fn upload_file_path(config: &Config, workspace_id: Uuid, id: Uuid, ext: &str) -> PathBuf {
    root(config)
        .join("files")
        .join(workspace_id.to_string())
        .join(format!("{id}.{ext}"))
}

pub fn upload_object_key(workspace_id: Uuid, id: Uuid, ext: &str) -> String {
    format!("{workspace_id}/{id}.{ext}")
}

pub fn export_file_path(config: &Config, job_id: Uuid) -> PathBuf {
    root(config).join("exports").join(format!("{job_id}.mp4"))
}

pub fn export_object_key(workspace_id: Uuid, job_id: Uuid) -> String {
    format!("{workspace_id}/exports/{job_id}.mp4")
}

pub async fn confined_existing_file(root: &Path, candidate: &Path) -> Option<PathBuf> {
    let root = tokio::fs::canonicalize(root).await.ok()?;
    let real = tokio::fs::canonicalize(candidate).await.ok()?;
    let meta = tokio::fs::metadata(&real).await.ok()?;
    if meta.is_file() && real.starts_with(&root) {
        Some(real)
    } else {
        None
    }
}

pub fn doc_path(config: &Config, workspace_id: Uuid, key: &str) -> PathBuf {
    root(config)
        .join("docs")
        .join(workspace_id.to_string())
        .join(format!("{key}.json"))
}

pub async fn read_upload(config: &Config, id: Uuid) -> anyhow::Result<DiskUpload> {
    let bytes = tokio::fs::read(upload_meta_path(config, id)).await?;
    Ok(serde_json::from_slice(&bytes)?)
}

pub async fn write_json(path: &Path, value: &impl Serialize) -> anyhow::Result<()> {
    if let Some(parent) = path.parent() {
        tokio::fs::create_dir_all(parent).await?;
    }
    let tmp = path.with_extension("json.tmp");
    tokio::fs::write(&tmp, serde_json::to_vec_pretty(value)?).await?;
    tokio::fs::rename(&tmp, path).await?;
    Ok(())
}

pub async fn read_job(config: &Config, id: Uuid) -> anyhow::Result<EditorJobRow> {
    let bytes = tokio::fs::read(job_path(config, id)).await?;
    Ok(serde_json::from_slice(&bytes)?)
}

pub async fn write_job(config: &Config, job: &EditorJobRow) -> anyhow::Result<()> {
    let mut value = serde_json::to_value(job)?;
    if matches!(job.status.as_str(), "running" | "cancel_requested") {
        value["locked_at"] = serde_json::json!(chrono::Utc::now());
    }
    write_json(&job_path(config, job.id), &value).await
}

pub async fn read_job_value(config: &Config, id: Uuid) -> anyhow::Result<serde_json::Value> {
    let bytes = tokio::fs::read(job_path(config, id)).await?;
    Ok(serde_json::from_slice(&bytes)?)
}

pub async fn list_uploads(config: &Config) -> anyhow::Result<Vec<DiskUpload>> {
    let dir = root(config).join("uploads");
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let mut uploads = Vec::new();
    let mut entries = tokio::fs::read_dir(&dir).await?;
    while let Some(entry) = entries.next_entry().await? {
        if entry.path().extension().and_then(|ext| ext.to_str()) != Some("json") {
            continue;
        }
        if let Ok(bytes) = tokio::fs::read(entry.path()).await {
            if let Ok(upload) = serde_json::from_slice::<DiskUpload>(&bytes) {
                uploads.push(upload);
            }
        }
    }
    Ok(uploads)
}

pub async fn list_jobs(config: &Config) -> anyhow::Result<Vec<EditorJobRow>> {
    let dir = root(config).join("jobs");
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let mut jobs = Vec::new();
    let mut entries = tokio::fs::read_dir(&dir).await?;
    while let Some(entry) = entries.next_entry().await? {
        if entry.path().extension().and_then(|ext| ext.to_str()) != Some("json") {
            continue;
        }
        if let Ok(bytes) = tokio::fs::read(entry.path()).await {
            if let Ok(job) = serde_json::from_slice::<EditorJobRow>(&bytes) {
                jobs.push(job);
            }
        }
    }
    jobs.sort_by_key(|job| job.id);
    Ok(jobs)
}

pub fn missing_schema(err: &str) -> bool {
    let text = err.to_ascii_lowercase();
    let mentions_editor_table = text.contains("editor_export_jobs")
        || text.contains("editor_uploads")
        || text.contains("editor_docs");
    let schema_missing = text.contains("pgrst205")
        || text.contains("42p01")
        || text.contains("could not find the table")
        || text.contains("does not exist")
        || text.contains("schema cache");
    mentions_editor_table && schema_missing
}

#[cfg(test)]
mod tests {
    use super::missing_schema;

    #[test]
    fn detects_only_missing_editor_schema() {
        assert!(missing_schema(
            "Could not find the table 'public.editor_uploads' in the schema cache"
        ));
        assert!(missing_schema("PGRST205: editor_docs"));
        assert!(!missing_schema("404 Not Found"));
        assert!(!missing_schema("PGRST301 JWT expired"));
        assert!(!missing_schema("duplicate key value"));
    }

    #[test]
    fn server_export_path_stays_under_editor_state() {
        let config = crate::test_config();
        let job_id = uuid::Uuid::nil();
        let path = super::export_file_path(&config, job_id);
        assert!(path.starts_with(config.storage_dir.join("editor-state").join("exports")));
        assert_eq!(
            path.file_name().and_then(|name| name.to_str()),
            Some("00000000-0000-0000-0000-000000000000.mp4")
        );
        let workspace = uuid::Uuid::nil();
        assert_eq!(
            super::upload_object_key(workspace, job_id, "mp4"),
            "00000000-0000-0000-0000-000000000000/00000000-0000-0000-0000-000000000000.mp4"
        );
        assert_eq!(
            super::export_object_key(workspace, job_id),
            "00000000-0000-0000-0000-000000000000/exports/00000000-0000-0000-0000-000000000000.mp4"
        );
    }
}
