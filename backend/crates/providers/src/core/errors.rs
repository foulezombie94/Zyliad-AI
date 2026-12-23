use thiserror::Error;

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

impl From<reqwest::Error> for ProviderError {
    fn from(value: reqwest::Error) -> Self {
        if value.is_timeout() {
            Self::Timeout
        } else {
            Self::Http(value.to_string())
        }
    }
}
