use async_trait::async_trait;
use serde_json::json;

use super::ids::is_veo_operation_name;
use super::{VideoJob, VideoProvider, VideoRequest, VideoStatus};
use crate::core::auth::AuthMode;
use crate::core::errors::ProviderError;
use crate::core::http_client::HttpClient;

pub struct VeoVideo {
    client: HttpClient,
}

impl VeoVideo {
    pub fn new(api_key: String) -> Self {
        Self {
            client: HttpClient::new(
                "https://generativelanguage.googleapis.com/v1beta",
                AuthMode::Header {
                    name: "x-goog-api-key".into(),
                    value: api_key,
                },
            ),
        }
    }
}

#[async_trait]
impl VideoProvider for VeoVideo {
    async fn generate(&self, request: VideoRequest) -> Result<VideoJob, ProviderError> {
        let body = json!({
            "instances": [{ "prompt": request.prompt }],
            "parameters": { "aspectRatio": request.aspect_ratio }
        });
        let value: serde_json::Value = self
            .client
            .post_json("/models/veo-3.0-generate-preview:predictLongRunning", &body)
            .await?;
        let job_id = value["name"]
            .as_str()
            .ok_or_else(|| ProviderError::Response("missing veo operation".into()))?;
        if !is_veo_operation_name(job_id) {
            return Err(ProviderError::response("invalid veo operation name"));
        }
        Ok(VideoJob {
            job_id: job_id.to_string(),
        })
    }

    async fn get_status(&self, job_id: &str) -> Result<VideoStatus, ProviderError> {
        if !is_veo_operation_name(job_id) {
            return Err(ProviderError::response("invalid veo operation name"));
        }
        let value: serde_json::Value = self.client.get_json(&format!("/{job_id}")).await?;
        Ok(VideoStatus {
            status: if value["done"].as_bool() == Some(true) {
                "succeeded".into()
            } else {
                "processing".into()
            },
            output_url: value["response"]["videos"][0]["uri"]
                .as_str()
                .map(ToOwned::to_owned),
        })
    }

    async fn cancel(&self, _job_id: &str) -> Result<(), ProviderError> {
        Ok(())
    }
}
