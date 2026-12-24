use super::models::{EditorJobRow, EditorUploadRow, StagedSource};
use super::storage::EditorRuntime;
use crate::edit::{ResolvedAsset, TimelineExport};
use crate::storage::LocalStorage;
use std::path::{Path, PathBuf};
use uuid::Uuid;
use zyliad_core::config::Config;
use zyliad_core::models::{Asset, Generation};
use zyliad_core::supabase::{eq, select_all, Supabase};

pub(crate) async fn resolve_job_assets(
    config: &Config,
    supabase: &Supabase,
    runtime: &EditorRuntime,
    token: &str,
    job: &EditorJobRow,
    timeline: &TimelineExport,
    work_root: &Path,
) -> anyhow::Result<Vec<ResolvedAsset>> {
    let mut resolved = Vec::new();
    let staged: Vec<StagedSource> =
        serde_json::from_value(job.staged_sources.clone()).unwrap_or_default();
    let local = LocalStorage::new(config)?;

    for asset in &timeline.assets {
        if let Some(upload_id) = asset.upload_id.as_deref() {
            let id = Uuid::parse_str(upload_id)?;
            let dest_dir = work_root.join("uploads");
            tokio::fs::create_dir_all(&dest_dir).await?;
            match supabase
                .select::<EditorUploadRow>(
                    token,
                    "editor_uploads",
                    &format!("{}&{}", select_all(), eq("id", id)),
                )
                .await
            {
                Ok(rows) => {
                    let upload = rows
                        .into_iter()
                        .next()
                        .ok_or_else(|| anyhow::anyhow!("Upload {upload_id} introuvable."))?;
                    if upload.workspace_id != job.workspace_id {
                        anyhow::bail!("Upload hors workspace.");
                    }
                    let dest = dest_dir.join(format!("{id}.{}", upload.ext));
                    runtime
                        .download_to(supabase, token, &upload.storage_path, &dest)
                        .await?;
                    resolved.push(ResolvedAsset {
                        id: asset.id.clone(),
                        kind: upload.kind,
                        path: dest,
                    });
                }
                Err(_) => {
                    let meta_path = config
                        .storage_dir
                        .join("editor-state")
                        .join("uploads")
                        .join(format!("{id}.json"));
                    let raw = tokio::fs::read(&meta_path).await?;
                    let meta: serde_json::Value = serde_json::from_slice(&raw)?;
                    let ext = meta.get("ext").and_then(|v| v.as_str()).unwrap_or("bin");
                    let kind = meta
                        .get("kind")
                        .and_then(|v| v.as_str())
                        .unwrap_or("video")
                        .to_string();
                    let storage_path = meta
                        .get("storage_path")
                        .and_then(|v| v.as_str())
                        .unwrap_or_default();
                    let source = PathBuf::from(storage_path);
                    let dest = dest_dir.join(format!("{id}.{ext}"));
                    if source.exists() {
                        tokio::fs::copy(&source, &dest).await?;
                    } else {
                        anyhow::bail!("Upload {upload_id} introuvable.");
                    }
                    resolved.push(ResolvedAsset {
                        id: asset.id.clone(),
                        kind,
                        path: dest,
                    });
                }
            }
            continue;
        }
        if let Some(asset_id) = asset.asset_id.as_deref() {
            if let Some(staged_item) = staged.iter().find(|item| item.asset_id == asset_id) {
                let dest = work_root.join(format!("source-{asset_id}"));
                runtime
                    .download_to(supabase, token, &staged_item.storage_path, &dest)
                    .await?;
                resolved.push(ResolvedAsset {
                    id: asset.id.clone(),
                    kind: staged_item.kind.clone(),
                    path: dest,
                });
                continue;
            }
            let rows: Vec<Asset> = supabase
                .select(
                    token,
                    "assets",
                    &format!("{}&{}", select_all(), eq("id", asset_id)),
                )
                .await
                .map_err(|err| anyhow::anyhow!(err.to_string()))?;
            let found = rows
                .into_iter()
                .next()
                .ok_or_else(|| anyhow::anyhow!("Asset {asset_id} introuvable."))?;
            if found.workspace_id != job.workspace_id {
                anyhow::bail!("Asset hors workspace.");
            }
            let local_path = local.path_for(&found.storage_key);
            if local_path.exists() {
                resolved.push(ResolvedAsset {
                    id: asset.id.clone(),
                    kind: if asset.kind.is_empty() {
                        found.kind
                    } else {
                        asset.kind.clone()
                    },
                    path: local_path,
                });
            } else {
                anyhow::bail!("Média source {asset_id} indisponible sur ce worker.");
            }
        }
    }
    Ok(resolved)
}

pub async fn stage_generation_assets(
    config: &Config,
    supabase: &Supabase,
    runtime: &EditorRuntime,
    token: &str,
    workspace_id: Uuid,
    timeline: &TimelineExport,
) -> anyhow::Result<Vec<StagedSource>> {
    let local = LocalStorage::new(config)?;
    let mut staged = Vec::new();
    for asset in &timeline.assets {
        let Some(asset_id) = asset.asset_id.as_deref() else {
            continue;
        };
        let rows: Vec<Asset> = supabase
            .select(
                token,
                "assets",
                &format!("{}&{}", select_all(), eq("id", asset_id)),
            )
            .await
            .map_err(|err| anyhow::anyhow!(err.to_string()))?;
        let Some(found) = rows.into_iter().next() else {
            continue;
        };
        if found.workspace_id != workspace_id {
            anyhow::bail!("Asset hors workspace.");
        }
        let path = local.path_for(&found.storage_key);
        if !path.exists() {
            continue;
        }
        let storage_path = format!("{workspace_id}/sources/{asset_id}");
        let mime = found
            .mime_type
            .clone()
            .unwrap_or_else(|| "application/octet-stream".into());
        if let Err(err) = runtime
            .upload_file(config, supabase, token, &storage_path, &mime, &path)
            .await
        {
            if supabase.service_token().is_some() {
                anyhow::bail!("Préparation du média source {asset_id} impossible: {err}");
            }
            tracing::warn!("editor staging fallback without service key: {err}");
            continue;
        }
        staged.push(StagedSource {
            asset_id: asset_id.to_string(),
            storage_path,
            kind: found.kind,
        });
    }
    Ok(staged)
}

pub(crate) async fn load_owned_generation(
    supabase: &Supabase,
    token: &str,
    id: Uuid,
    workspace_id: Uuid,
) -> anyhow::Result<Generation> {
    let rows: Vec<Generation> = supabase
        .select(
            token,
            "generations",
            &format!("{}&{}", select_all(), eq("id", id)),
        )
        .await
        .map_err(|err| anyhow::anyhow!(err.to_string()))?;
    let generation = rows
        .into_iter()
        .next()
        .ok_or_else(|| anyhow::anyhow!("Génération introuvable"))?;
    if generation.workspace_id != workspace_id {
        anyhow::bail!("Génération hors workspace.");
    }
    Ok(generation)
}
