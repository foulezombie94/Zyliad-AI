use super::models::EDITOR_BUCKET;
use serde_json::json;
use std::path::Path;
use zyliad_core::config::Config;
use zyliad_core::supabase::Supabase;

pub struct EditorRuntime {
    http: reqwest::Client,
}

impl Default for EditorRuntime {
    fn default() -> Self {
        Self::new()
    }
}

impl EditorRuntime {
    pub fn new() -> Self {
        Self {
            http: reqwest::Client::builder()
                .connect_timeout(std::time::Duration::from_secs(10))
                .timeout(std::time::Duration::from_secs(300))
                .build()
                .expect("editor storage http client"),
        }
    }

    pub async fn upload_file(
        &self,
        _config: &Config,
        supabase: &Supabase,
        token: &str,
        storage_path: &str,
        mime: &str,
        path: &Path,
    ) -> anyhow::Result<()> {
        let file = tokio::fs::File::open(path).await?;
        let stream = futures::stream::unfold(file, |mut file| async move {
            use tokio::io::AsyncReadExt;
            let mut buf = vec![0u8; 64 * 1024];
            match file.read(&mut buf).await {
                Ok(0) => None,
                Ok(n) => {
                    buf.truncate(n);
                    Some((Ok::<_, std::io::Error>(buf), file))
                }
                Err(err) => Some((Err(err), file)),
            }
        });
        let url = format!(
            "{}/storage/v1/object/{EDITOR_BUCKET}/{storage_path}",
            supabase.url()
        );
        let response = self
            .http
            .post(url)
            .header("apikey", api_key(supabase, token))
            .header("Authorization", format!("Bearer {token}"))
            .header("Content-Type", mime)
            .header("x-upsert", "true")
            .body(reqwest::Body::wrap_stream(stream))
            .send()
            .await?;
        if !response.status().is_success() {
            anyhow::bail!(
                "Upload stockage impossible: {}",
                response.text().await.unwrap_or_default()
            );
        }
        Ok(())
    }

    pub async fn upload_bytes(
        &self,
        _config: &Config,
        supabase: &Supabase,
        token: &str,
        storage_path: &str,
        mime: &str,
        bytes: Vec<u8>,
    ) -> anyhow::Result<()> {
        let url = format!(
            "{}/storage/v1/object/{EDITOR_BUCKET}/{storage_path}",
            supabase.url()
        );
        let response = self
            .http
            .post(url)
            .header("apikey", api_key(supabase, token))
            .header("Authorization", format!("Bearer {token}"))
            .header("Content-Type", mime)
            .header("x-upsert", "true")
            .body(bytes)
            .send()
            .await?;
        if !response.status().is_success() {
            anyhow::bail!(
                "Upload stockage impossible: {}",
                response.text().await.unwrap_or_default()
            );
        }
        Ok(())
    }

    pub async fn download_to(
        &self,
        supabase: &Supabase,
        token: &str,
        storage_path: &str,
        dest: &Path,
    ) -> anyhow::Result<()> {
        if let Some(parent) = dest.parent() {
            tokio::fs::create_dir_all(parent).await?;
        }
        let url = format!(
            "{}/storage/v1/object/{EDITOR_BUCKET}/{storage_path}",
            supabase.url()
        );
        let response = self
            .http
            .get(url)
            .header("apikey", api_key(supabase, token))
            .header("Authorization", format!("Bearer {token}"))
            .send()
            .await?;
        if !response.status().is_success() {
            anyhow::bail!(
                "Téléchargement stockage impossible: {}",
                response.text().await.unwrap_or_default()
            );
        }
        let mut dest_file = tokio::fs::File::create(dest).await?;
        let mut stream = response.bytes_stream();
        use futures::StreamExt;
        use tokio::io::AsyncWriteExt;
        while let Some(chunk) = stream.next().await {
            dest_file.write_all(&chunk?).await?;
        }
        dest_file.flush().await?;
        Ok(())
    }

    pub async fn delete_object(
        &self,
        supabase: &Supabase,
        token: &str,
        storage_path: &str,
    ) -> anyhow::Result<()> {
        let url = format!(
            "{}/storage/v1/object/{EDITOR_BUCKET}/{storage_path}",
            supabase.url()
        );
        let response = self
            .http
            .delete(url)
            .header("apikey", api_key(supabase, token))
            .header("Authorization", format!("Bearer {token}"))
            .send()
            .await?;
        if !response.status().is_success() && response.status().as_u16() != 404 {
            anyhow::bail!(
                "Suppression stockage impossible: {}",
                response.text().await.unwrap_or_default()
            );
        }
        Ok(())
    }

    pub async fn signed_url(
        &self,
        supabase: &Supabase,
        token: &str,
        storage_path: &str,
        expires_in: u32,
    ) -> anyhow::Result<String> {
        let url = format!(
            "{}/storage/v1/object/sign/{EDITOR_BUCKET}/{storage_path}",
            supabase.url()
        );
        let response = self
            .http
            .post(url)
            .header("apikey", api_key(supabase, token))
            .header("Authorization", format!("Bearer {token}"))
            .json(&json!({ "expiresIn": expires_in }))
            .send()
            .await?;
        if !response.status().is_success() {
            anyhow::bail!(
                "URL signée impossible: {}",
                response.text().await.unwrap_or_default()
            );
        }
        let value: serde_json::Value = response.json().await?;
        let signed = value
            .get("signedURL")
            .or_else(|| value.get("signedUrl"))
            .and_then(|item| item.as_str())
            .ok_or_else(|| anyhow::anyhow!("URL signée absente."))?;
        if signed.starts_with("http") {
            Ok(signed.to_string())
        } else {
            Ok(format!("{}/storage/v1{signed}", supabase.url()))
        }
    }
}

fn api_key<'a>(supabase: &'a Supabase, token: &'a str) -> &'a str {
    if supabase.service_token() == Some(token) {
        token
    } else {
        supabase.publishable_key()
    }
}
