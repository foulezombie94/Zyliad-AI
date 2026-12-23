use reqwest::Client;
use serde::de::DeserializeOwned;
use serde::Serialize;

use super::auth::AuthMode;
use super::errors::ProviderError;
use super::retry::with_retry;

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
        with_retry(|| async {
            let url = format!("{}{}", self.base_url, path);
            let builder = self.auth.apply(self.inner.post(url).json(body));
            let response = builder.send().await?;
            let status = response.status();
            let text = response.text().await?;
            if !status.is_success() {
                return Err(ProviderError::Response(format!("{status}: {text}")));
            }
            serde_json::from_str(&text).map_err(|e| ProviderError::Response(e.to_string()))
        })
        .await
    }

    pub async fn get_json<T: DeserializeOwned>(&self, path: &str) -> Result<T, ProviderError> {
        with_retry(|| async {
            let url = format!("{}{}", self.base_url, path);
            let builder = self.auth.apply(self.inner.get(url));
            let response = builder.send().await?;
            let status = response.status();
            let text = response.text().await?;
            if !status.is_success() {
                return Err(ProviderError::Response(format!("{status}: {text}")));
            }
            serde_json::from_str(&text).map_err(|e| ProviderError::Response(e.to_string()))
        })
        .await
    }
}
