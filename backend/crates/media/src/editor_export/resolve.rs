use super::models::{EditorJobRow, EditorUploadRow, StagedSource};
use super::sniff::{allowed_media_ext, id3v2_audio_offset, sniff_media};
use super::storage::EditorRuntime;
use crate::edit::{ResolvedAsset, TimelineExport};
use crate::storage::LocalStorage;
use serde::Deserialize;
use std::path::{Path, PathBuf};
use tokio::io::AsyncReadExt;
use uuid::Uuid;
use zyliad_core::config::Config;
use zyliad_core::models::{Asset, Generation};
use zyliad_core::supabase::{eq, select_all, Supabase};

#[derive(Debug, Deserialize)]
struct DiskUploadMeta {
    id: Uuid,
    workspace_id: Uuid,
    #[serde(default)]
    kind: String,
    #[serde(default)]
    ext: String,
    #[serde(default)]
    storage_path: String,
}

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
                    let ext = allowed_media_ext(&upload.ext)
                        .ok_or_else(|| anyhow::anyhow!("Extension d'upload refusée."))?;
                    let object_key = format!("{}/{id}.{ext}", job.workspace_id);
                    let dest = dest_dir.join(format!("{id}.{ext}"));
                    runtime
                        .download_to(supabase, token, &object_key, &dest)
                        .await?;
                    let kind = verify_sniffed_media(&dest, ext).await?;
                    resolved.push(ResolvedAsset {
                        id: asset.id.clone(),
                        kind,
                        path: dest,
                    });
                }
                Err(_) => {
                    let resolved_upload = resolve_disk_upload(&local, job, id, &dest_dir).await?;
                    resolved.push(ResolvedAsset {
                        id: asset.id.clone(),
                        kind: resolved_upload.0,
                        path: resolved_upload.1,
                    });
                }
            }
            continue;
        }
        if let Some(asset_id) = asset.asset_id.as_deref() {
            let asset_uuid = Uuid::parse_str(asset_id)?;
            if let Some(staged_item) = staged.iter().find(|item| item.asset_id == asset_id) {
                let staged_uuid = Uuid::parse_str(&staged_item.asset_id)?;
                if staged_uuid != asset_uuid {
                    anyhow::bail!("Asset stagé incohérent.");
                }
                ensure_workspace_object_key(job.workspace_id, &staged_item.storage_path)?;
                let dest = work_root.join(format!("source-{asset_uuid}"));
                runtime
                    .download_to(supabase, token, &staged_item.storage_path, &dest)
                    .await?;
                let kind = sniff_generation_source(&dest).await?;
                resolved.push(ResolvedAsset {
                    id: asset.id.clone(),
                    kind,
                    path: dest,
                });
                continue;
            }
            let rows: Vec<Asset> = supabase
                .select(
                    token,
                    "assets",
                    &format!("{}&{}", select_all(), eq("id", asset_uuid)),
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
            let local_path =
                confined_workspace_asset(&local, job.workspace_id, &found.storage_key)?;
            if local_path.exists() {
                let kind = sniff_generation_source(&local_path).await?;
                resolved.push(ResolvedAsset {
                    id: asset.id.clone(),
                    kind,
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
        let asset_uuid = Uuid::parse_str(asset_id)?;
        let rows: Vec<Asset> = supabase
            .select(
                token,
                "assets",
                &format!("{}&{}", select_all(), eq("id", asset_uuid)),
            )
            .await
            .map_err(|err| anyhow::anyhow!(err.to_string()))?;
        let Some(found) = rows.into_iter().next() else {
            continue;
        };
        if found.workspace_id != workspace_id {
            anyhow::bail!("Asset hors workspace.");
        }
        let path = confined_workspace_asset(&local, workspace_id, &found.storage_key)?;
        if !path.exists() {
            continue;
        }
        sniff_generation_source(&path).await?;
        let storage_path = format!("{workspace_id}/sources/{asset_uuid}");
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
            asset_id: asset_uuid.to_string(),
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

async fn resolve_disk_upload(
    local: &LocalStorage,
    job: &EditorJobRow,
    id: Uuid,
    dest_dir: &Path,
) -> anyhow::Result<(String, PathBuf)> {
    let meta_path = local
        .root()
        .join("editor-state")
        .join("uploads")
        .join(format!("{id}.json"));
    let meta_path = local.confine_path(&meta_path)?;
    let raw = tokio::fs::read(&meta_path).await?;
    let meta: DiskUploadMeta = serde_json::from_slice(&raw)?;
    if meta.id != id {
        anyhow::bail!("Métadonnées d'upload incohérentes.");
    }
    if meta.workspace_id != job.workspace_id {
        anyhow::bail!("Upload hors workspace.");
    }
    let ext = allowed_media_ext(&meta.ext)
        .ok_or_else(|| anyhow::anyhow!("Extension d'upload refusée."))?;
    let source = confined_disk_upload_source(local, job.workspace_id, id, ext, &meta)?;
    if !source.exists() {
        anyhow::bail!("Upload {id} introuvable.");
    }
    let dest = dest_dir.join(format!("{id}.{ext}"));
    tokio::fs::copy(&source, &dest).await?;
    let kind = verify_sniffed_media(&dest, ext).await?;
    Ok((
        if meta.kind.is_empty() {
            kind
        } else {
            meta.kind
        },
        dest,
    ))
}

fn confined_disk_upload_source(
    local: &LocalStorage,
    workspace_id: Uuid,
    id: Uuid,
    ext: &str,
    meta: &DiskUploadMeta,
) -> anyhow::Result<PathBuf> {
    let expected = local
        .root()
        .join("editor-state")
        .join("files")
        .join(workspace_id.to_string())
        .join(format!("{id}.{ext}"));
    if let Ok(confined) = local.confine_path(&expected) {
        if confined.exists() {
            return Ok(confined);
        }
    }
    if meta.storage_path.is_empty() {
        anyhow::bail!("Chemin d'upload disque manquant.");
    }
    let candidate = PathBuf::from(&meta.storage_path);
    let confined = local.confine_path(&candidate)?;
    let editor_state = local.confine_path(&local.root().join("editor-state"))?;
    let editor_state = editor_state.canonicalize().unwrap_or(editor_state);
    let confined_cmp = confined.canonicalize().unwrap_or_else(|_| confined.clone());
    if confined_cmp != editor_state && !confined_cmp.starts_with(&editor_state) {
        anyhow::bail!("Fichier d'upload hors stockage éditeur.");
    }
    Ok(confined)
}

fn confined_workspace_asset(
    local: &LocalStorage,
    workspace_id: Uuid,
    storage_key: &str,
) -> anyhow::Result<PathBuf> {
    let prefix = format!("{workspace_id}/");
    if !storage_key.starts_with(&prefix) {
        anyhow::bail!("Clé média hors workspace.");
    }
    local.try_path_for(storage_key)
}

fn ensure_workspace_object_key(workspace_id: Uuid, storage_path: &str) -> anyhow::Result<()> {
    let prefix = format!("{workspace_id}/");
    if !storage_path.starts_with(&prefix) {
        anyhow::bail!("Source stagée hors workspace.");
    }
    if storage_path.contains('\0')
        || storage_path.contains("..")
        || storage_path.contains('\\')
        || Path::new(storage_path).is_absolute()
    {
        anyhow::bail!("Chemin de source stagée invalide.");
    }
    Ok(())
}

async fn verify_sniffed_media(path: &Path, expected_ext: &str) -> anyhow::Result<String> {
    let (kind, ext) = sniff_media_file(path).await?;
    if ext != expected_ext {
        anyhow::bail!("L'extension du média ne correspond pas au contenu.");
    }
    Ok(kind)
}

async fn sniff_generation_source(path: &Path) -> anyhow::Result<String> {
    let (kind, ext) = sniff_media_file(path).await?;
    if let Some(expected) = path
        .extension()
        .and_then(|value| value.to_str())
        .and_then(allowed_media_ext)
    {
        if ext != expected {
            anyhow::bail!("L'extension du média ne correspond pas au contenu.");
        }
    }
    Ok(kind)
}

async fn sniff_media_file(path: &Path) -> anyhow::Result<(String, &'static str)> {
    let mut file = tokio::fs::File::open(path).await?;
    let mut header = vec![0u8; 32];
    let read = file.read(&mut header).await?;
    header.truncate(read);
    if header.starts_with(b"ID3") {
        let Some(offset) = id3v2_audio_offset(&header) else {
            anyhow::bail!("Le contenu du média n'est pas reconnu.");
        };
        let need = offset.saturating_add(2);
        if need > 1_048_576 {
            anyhow::bail!("Le contenu du média n'est pas reconnu.");
        }
        if header.len() < need {
            header.resize(need, 0);
            file = tokio::fs::File::open(path).await?;
            let read = file.read(&mut header).await?;
            header.truncate(read);
        }
    }
    let Some((kind, ext)) = sniff_media(&header) else {
        anyhow::bail!("Le contenu du média n'est pas reconnu.");
    };
    Ok((kind.to_string(), ext))
}
