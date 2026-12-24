use async_trait::async_trait;
use serde_json::json;

use super::ids::is_kling_task_id;
use super::{VideoJob, VideoProvider, VideoRequest, VideoStatus};
use crate::core::auth::AuthMode;
use crate::core::errors::ProviderError;
use crate::core::http_client::HttpClient;

pub struct KlingVideo {
    client: HttpClient,
}

impl KlingVideo {
    pub fn new(api_key: String) -> Self {
        Self {
            client: HttpClient::new("https://api.klingai.com", AuthMode::Bearer(api_key)),
        }
    }
}

#[async_trait]
impl VideoProvider for KlingVideo {
    async fn generate(&self, request: VideoRequest) -> Result<VideoJob, ProviderError> {
        let body = json!({
            "prompt": request.prompt,
            "duration": request.duration_seconds,
            "aspect_ratio": request.aspect_ratio,
        });
        let value: serde_json::Value = self
            .client
            .post_json("/v1/videos/text2video", &body)
            .await?;
        let job_id = value["data"]["task_id"]
            .as_str()
            .ok_or_else(|| ProviderError::Response("missing kling task id".into()))?;
        if !is_kling_task_id(job_id) {
            return Err(ProviderError::response("invalid kling task id"));
        }
        Ok(VideoJob {
            job_id: job_id.to_string(),
        })
    }

    async fn get_status(&self, job_id: &str) -> Result<VideoStatus, ProviderError> {
        if !is_kling_task_id(job_id) {
            return Err(ProviderError::response("invalid kling task id"));
        }
        let value: serde_json::Value = self
            .client
            .get_json(&format!("/v1/videos/text2video/{job_id}"))
            .await?;
        Ok(VideoStatus {
            status: value["data"]["task_status"]
                .as_str()
                .unwrap_or("processing")
                .to_string(),
            output_url: value["data"]["task_result"]["videos"][0]["url"]
                .as_str()
                .map(ToOwned::to_owned),
        })
    }

    async fn cancel(&self, _job_id: &str) -> Result<(), ProviderError> {
        Ok(())
    }
}
