use async_trait::async_trait;
use serde::{Deserialize, Serialize};

use crate::core::errors::ProviderError;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImageRequest {
    pub prompt: String,
}

#[async_trait]
pub trait ImageProvider: Send + Sync {
    async fn generate(&self, request: ImageRequest) -> Result<String, ProviderError>;
}

pub struct LocalImageProvider;

#[async_trait]
impl ImageProvider for LocalImageProvider {
    async fn generate(&self, request: ImageRequest) -> Result<String, ProviderError> {
        Ok(request.prompt)
    }
}
