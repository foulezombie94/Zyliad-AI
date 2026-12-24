use thiserror::Error;

use super::redact::redact_query_strings;

#[derive(Debug, Error)]
pub enum ProviderError {
    #[error("provider http error: {0}")]
    Http(String),
    #[error("provider auth error: {0}")]
    Auth(String),
    #[error("provider response error: {0}")]
    Response(String),
    #[error("provider timeout")]
    Timeout,
    #[error("provider unavailable: {0}")]
    Unavailable(String),
}

impl ProviderError {
    pub fn http(message: impl AsRef<str>) -> Self {
        Self::Http(redact_query_strings(message.as_ref()))
    }

    pub fn auth(message: impl AsRef<str>) -> Self {
        Self::Auth(redact_query_strings(message.as_ref()))
    }

    pub fn response(message: impl AsRef<str>) -> Self {
        Self::Response(redact_query_strings(message.as_ref()))
    }

    pub fn unavailable(message: impl AsRef<str>) -> Self {
        Self::Unavailable(redact_query_strings(message.as_ref()))
    }
}

impl From<reqwest::Error> for ProviderError {
    fn from(value: reqwest::Error) -> Self {
        if value.is_timeout() {
            Self::Timeout
        } else {
            Self::http(value.to_string())
        }
    }
}
