use std::path::{Component, Path, PathBuf};

use zyliad_core::config::Config;

const MAX_STORAGE_KEY_LEN: usize = 512;

#[derive(Clone)]
pub struct LocalStorage {
    root: PathBuf,
}

impl LocalStorage {
    pub fn new(config: &Config) -> anyhow::Result<Self> {
        std::fs::create_dir_all(&config.storage_dir)?;
        let root = config
            .storage_dir
            .canonicalize()
            .unwrap_or_else(|_| config.storage_dir.clone());
        Ok(Self { root })
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    /// Resolve a storage key to a path confined under `storage_dir`.
    /// Rejects absolute keys, parent segments, and keys that escape the root.
    pub fn try_path_for(&self, key: &str) -> anyhow::Result<PathBuf> {
        confine_key(&self.root, key)
    }

    /// Safe path resolver used by callers that expect `PathBuf`.
    /// Invalid keys never resolve outside `storage_dir`.
    pub fn path_for(&self, key: &str) -> PathBuf {
        self.try_path_for(key)
            .unwrap_or_else(|_| self.root.join(".invalid-storage-key"))
    }

    pub fn confine_path(&self, path: &Path) -> anyhow::Result<PathBuf> {
        confine_existing_or_joined(&self.root, path)
    }

    pub fn ensure_parent(&self, key: &str) -> anyhow::Result<PathBuf> {
        let path = self.try_path_for(key)?;
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        Ok(path)
    }

    pub fn exists(&self, key: &str) -> bool {
        self.try_path_for(key)
            .map(|path| path.exists())
            .unwrap_or(false)
    }

    pub fn provider_name(&self) -> &'static str {
        "local"
    }

    pub fn r2_configured(config: &Config) -> bool {
        config.r2_account_id.is_some()
            && config.r2_access_key.is_some()
            && config.r2_secret_key.is_some()
            && config.r2_bucket.is_some()
    }
}

pub fn confine_key(root: &Path, key: &str) -> anyhow::Result<PathBuf> {
    validate_storage_key(key)?;
    let joined = root.join(key);
    confine_joined(root, &joined)
}

fn validate_storage_key(key: &str) -> anyhow::Result<()> {
    if key.is_empty() {
        anyhow::bail!("Clé de stockage vide.");
    }
    if key.len() > MAX_STORAGE_KEY_LEN {
        anyhow::bail!("Clé de stockage trop longue.");
    }
    if key.contains('\0') {
        anyhow::bail!("Clé de stockage invalide.");
    }
    let path = Path::new(key);
    if path.is_absolute() {
        anyhow::bail!("Clé de stockage absolue refusée.");
    }
    for component in path.components() {
        match component {
            Component::Normal(part) => {
                let text = part.to_string_lossy();
                if text.is_empty() || text == "." || text == ".." || text.contains(':') {
                    anyhow::bail!("Clé de stockage invalide.");
                }
            }
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                anyhow::bail!("Clé de stockage hors racine refusée.");
            }
        }
    }
    if key.split(['/', '\\']).any(|part| part == "..") {
        anyhow::bail!("Segment parent refusé.");
    }
    Ok(())
}

fn confine_existing_or_joined(root: &Path, path: &Path) -> anyhow::Result<PathBuf> {
    if path
        .components()
        .any(|component| matches!(component, Component::ParentDir))
    {
        anyhow::bail!("Chemin avec segment parent refusé.");
    }
    let joined = if path.is_absolute() {
        path.to_path_buf()
    } else {
        root.join(path)
    };
    confine_joined(root, &joined)
}

fn confine_joined(root: &Path, candidate: &Path) -> anyhow::Result<PathBuf> {
    let root_norm = normalize_root(root);
    let lexical = lexical_normalize(candidate);
    if !path_within(&root_norm, &lexical) {
        anyhow::bail!("Chemin hors du répertoire de stockage.");
    }
    if let Ok(canon) = candidate.canonicalize() {
        if !path_within(&root_norm, &canon) {
            anyhow::bail!("Chemin hors du répertoire de stockage.");
        }
        return Ok(canon);
    }
    if let Some(parent) = candidate.parent() {
        if parent.exists() {
            if let Ok(parent_canon) = parent.canonicalize() {
                if !path_within(&root_norm, &parent_canon) {
                    anyhow::bail!("Chemin hors du répertoire de stockage.");
                }
            }
        }
    }
    Ok(lexical)
}

fn normalize_root(root: &Path) -> PathBuf {
    root.canonicalize()
        .unwrap_or_else(|_| lexical_normalize(root))
}

fn lexical_normalize(path: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for component in path.components() {
        match component {
            Component::Prefix(prefix) => out.push(prefix.as_os_str()),
            Component::RootDir => out.push(component.as_os_str()),
            Component::CurDir => {}
            Component::ParentDir => {
                let _ = out.pop();
            }
            Component::Normal(part) => out.push(part),
        }
    }
    out
}

fn path_within(root: &Path, candidate: &Path) -> bool {
    let root_cmp = strip_verbatim(root);
    let cand_cmp = strip_verbatim(candidate);
    cand_cmp == root_cmp || cand_cmp.starts_with(&root_cmp)
}

fn strip_verbatim(path: &Path) -> PathBuf {
    let text = path.to_string_lossy();
    if let Some(stripped) = text.strip_prefix(r"\\?\") {
        PathBuf::from(stripped)
    } else {
        path.to_path_buf()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn temp_root() -> PathBuf {
        let root = std::env::temp_dir().join(format!("zyliad-storage-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&root).unwrap();
        root.canonicalize().unwrap()
    }

    #[test]
    fn rejects_absolute_and_parent_keys() {
        let root = temp_root();
        assert!(confine_key(&root, "../secret").is_err());
        assert!(confine_key(&root, "foo/../../etc/passwd").is_err());
        assert!(confine_key(&root, "/etc/passwd").is_err());
        #[cfg(windows)]
        {
            assert!(confine_key(&root, r"C:\Windows\win.ini").is_err());
            assert!(confine_key(&root, r"..\secret").is_err());
        }
        let ok = confine_key(&root, "workspace/gen/export/final.mp4").unwrap();
        assert!(path_within(&root, &ok));
        let _ = fs::remove_dir_all(root);
    }
}
