use reqwest::Client;
use serde::de::DeserializeOwned;
use serde::Serialize;

use super::auth::AuthMode;
use super::errors::ProviderError;
use super::redact::redact_query_strings;
use super::retry::with_retry;

fn reject_unsafe_path(path: &str) -> Result<(), ProviderError> {
    if !path.starts_with('/')
        || path.contains("://")
        || path.contains('?')
        || path.contains('#')
        || path.contains("..")
        || path.contains('\\')
        || path.contains('%')
    {
        return Err(ProviderError::response("invalid provider path"));
    }
    Ok(())
}

#[derive(Clone)]
pub struct HttpClient {
    inner: Client,
    base_url: String,
    auth: AuthMode,
}

impl HttpClient {
    pub fn new(base_url: impl Into<String>, auth: AuthMode) -> Self {
        Self {
            inner: Client::builder()
                .timeout(std::time::Duration::from_secs(60))
                .build()
                .expect("http client"),
            base_url: base_url.into().trim_end_matches('/').to_string(),
            auth,
        }
    }

    pub async fn post_json<B: Serialize, T: DeserializeOwned>(
        &self,
        path: &str,
        body: &B,
    ) -> Result<T, ProviderError> {
        reject_unsafe_path(path)?;
        with_retry(|| async {
            let url = format!("{}{}", self.base_url, path);
            let builder = self.auth.apply(self.inner.post(url).json(body));
            let response = builder.send().await?;
            let status = response.status();
            let text = response.text().await?;
            if !status.is_success() {
                return Err(ProviderError::response(format!(
                    "{status}: {}",
                    redact_query_strings(&text)
                )));
            }
            serde_json::from_str(&text).map_err(|e| ProviderError::response(e.to_string()))
        })
        .await
    }

    pub async fn get_json<T: DeserializeOwned>(&self, path: &str) -> Result<T, ProviderError> {
        reject_unsafe_path(path)?;
        with_retry(|| async {
            let url = format!("{}{}", self.base_url, path);
            let builder = self.auth.apply(self.inner.get(url));
            let response = builder.send().await?;
            let status = response.status();
            let text = response.text().await?;
            if !status.is_success() {
                return Err(ProviderError::response(format!(
                    "{status}: {}",
                    redact_query_strings(&text)
                )));
            }
            serde_json::from_str(&text).map_err(|e| ProviderError::response(e.to_string()))
        })
        .await
    }
}
