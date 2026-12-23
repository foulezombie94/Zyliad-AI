use std::path::{Path, PathBuf};

use zyliad_core::config::Config;

#[derive(Clone)]
pub struct LocalStorage {
    root: PathBuf,
}

impl LocalStorage {
    pub fn new(config: &Config) -> anyhow::Result<Self> {
        std::fs::create_dir_all(&config.storage_dir)?;
        Ok(Self {
            root: config.storage_dir.clone(),
        })
    }

    pub fn path_for(&self, key: &str) -> PathBuf {
        self.root.join(key)
    }

    pub fn ensure_parent(&self, key: &str) -> anyhow::Result<PathBuf> {
        let path = self.path_for(key);
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        Ok(path)
    }

    pub fn exists(&self, key: &str) -> bool {
        Path::new(&self.path_for(key)).exists()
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
