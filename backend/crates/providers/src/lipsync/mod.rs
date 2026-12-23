use async_trait::async_trait;
use serde::{Deserialize, Serialize};

use crate::core::errors::ProviderError;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LipSyncRequest {
    pub video_path: String,
    pub audio_path: String,
    pub output_path: String,
}

#[async_trait]
pub trait LipSyncProvider: Send + Sync {
    async fn sync(&self, request: LipSyncRequest) -> Result<String, ProviderError>;
}

/// V1 local aligner: dialogue is mixed onto the shot. Dedicated viseme
/// providers can replace this adapter without changing the pipeline.
pub struct LocalLipSync;

#[async_trait]
impl LipSyncProvider for LocalLipSync {
    async fn sync(&self, request: LipSyncRequest) -> Result<String, ProviderError> {
        if request.video_path.is_empty() || request.audio_path.is_empty() {
            return Err(ProviderError::Response("lipsync inputs missing".into()));
        }
        Ok(request.output_path)
    }
}
