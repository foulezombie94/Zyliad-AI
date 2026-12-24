use reqwest::Client;
use serde::de::DeserializeOwned;
use serde::Serialize;

use super::auth::AuthMode;
use super::errors::ProviderError;
use super::redact::redact_query_strings;
use super::retry::with_retry;

/// JSON provider payloads are small; this bound stops unbounded buffering.
pub(crate) const MAX_JSON_RESPONSE_BYTES: usize = 4 * 1024 * 1024;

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

pub(crate) fn provider_http_client(timeout_secs: u64) -> Client {
    Client::builder()
        .timeout(std::time::Duration::from_secs(timeout_secs))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .expect("http client")
}

pub(crate) async fn read_limited_bytes(
    mut response: reqwest::Response,
    max_bytes: usize,
) -> Result<Vec<u8>, ProviderError> {
    if let Some(len) = response.content_length() {
        if len > max_bytes as u64 {
            return Err(ProviderError::response("provider response too large"));
        }
    }
    let mut buf = Vec::new();
    while let Some(chunk) = response.chunk().await? {
        if buf.len().saturating_add(chunk.len()) > max_bytes {
            return Err(ProviderError::response("provider response too large"));
        }
        buf.extend_from_slice(&chunk);
    }
    Ok(buf)
}

async fn read_limited_text(
    response: reqwest::Response,
    max_bytes: usize,
) -> Result<String, ProviderError> {
    let bytes = read_limited_bytes(response, max_bytes).await?;
    Ok(String::from_utf8_lossy(&bytes).into_owned())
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
            inner: provider_http_client(60),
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
            let text = read_limited_text(response, MAX_JSON_RESPONSE_BYTES).await?;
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
            let text = read_limited_text(response, MAX_JSON_RESPONSE_BYTES).await?;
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
