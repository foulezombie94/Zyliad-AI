pub mod ids;
pub mod kling;
pub mod veo;

pub use ids::is_server_issued_job_id;

use async_trait::async_trait;
use serde::{Deserialize, Serialize};

use crate::core::errors::ProviderError;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VideoRequest {
    pub prompt: String,
    pub duration_seconds: u32,
    pub aspect_ratio: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VideoJob {
    pub job_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VideoStatus {
    pub status: String,
    pub output_url: Option<String>,
}

#[async_trait]
pub trait VideoProvider: Send + Sync {
    async fn generate(&self, request: VideoRequest) -> Result<VideoJob, ProviderError>;
    async fn get_status(&self, job_id: &str) -> Result<VideoStatus, ProviderError>;
    async fn cancel(&self, job_id: &str) -> Result<(), ProviderError>;
}

pub struct LocalVideoProvider;

#[async_trait]
impl VideoProvider for LocalVideoProvider {
    async fn generate(&self, request: VideoRequest) -> Result<VideoJob, ProviderError> {
        Ok(VideoJob {
            job_id: format!("local-{}", request.prompt.len()),
        })
    }

    async fn get_status(&self, job_id: &str) -> Result<VideoStatus, ProviderError> {
        Ok(VideoStatus {
            status: "succeeded".into(),
            output_url: Some(job_id.to_string()),
        })
    }

    async fn cancel(&self, _job_id: &str) -> Result<(), ProviderError> {
        Ok(())
    }
}
