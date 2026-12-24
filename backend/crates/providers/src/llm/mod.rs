use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use serde_json::json;
use zyliad_core::config::Config;

use crate::core::auth::AuthMode;
use crate::core::errors::ProviderError;
use crate::core::http_client::HttpClient;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LlmRequest {
    pub system: String,
    pub prompt: String,
}

#[async_trait]
pub trait LlmProvider: Send + Sync {
    async fn complete_json(&self, request: LlmRequest) -> Result<serde_json::Value, ProviderError>;
}

pub struct OpenAiLlm {
    client: HttpClient,
}

impl OpenAiLlm {
    pub fn new(api_key: String) -> Self {
        Self {
            client: HttpClient::new("https://api.openai.com/v1", AuthMode::Bearer(api_key)),
        }
    }
}

#[async_trait]
impl LlmProvider for OpenAiLlm {
    async fn complete_json(&self, request: LlmRequest) -> Result<serde_json::Value, ProviderError> {
        let body = json!({
            "model": "gpt-4.1-mini",
            "response_format": { "type": "json_object" },
            "messages": [
                { "role": "system", "content": request.system },
                { "role": "user", "content": request.prompt }
            ]
        });
        let value: serde_json::Value = self.client.post_json("/chat/completions", &body).await?;
        let content = value["choices"][0]["message"]["content"]
            .as_str()
            .ok_or_else(|| ProviderError::Response("missing llm content".into()))?;
        serde_json::from_str(content).map_err(|e| ProviderError::Response(e.to_string()))
    }
}

pub struct LocalLlm;

#[async_trait]
impl LlmProvider for LocalLlm {
    async fn complete_json(
        &self,
        _request: LlmRequest,
    ) -> Result<serde_json::Value, ProviderError> {
        Err(ProviderError::Unavailable(
            "local llm uses the story engine directly".into(),
        ))
    }
}

pub struct GeminiLlm {
    client: HttpClient,
}

impl GeminiLlm {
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
impl LlmProvider for GeminiLlm {
    async fn complete_json(&self, request: LlmRequest) -> Result<serde_json::Value, ProviderError> {
        let body = json!({
            "contents": [{
                "parts": [{ "text": format!("{}\n\n{}", request.system, request.prompt) }]
            }],
            "generationConfig": { "responseMimeType": "application/json" }
        });
        let value: serde_json::Value = self
            .client
            .post_json("/models/gemini-2.0-flash:generateContent", &body)
            .await?;
        let content = value["candidates"][0]["content"]["parts"][0]["text"]
            .as_str()
            .ok_or_else(|| ProviderError::Response("missing gemini content".into()))?;
        serde_json::from_str(content).map_err(|e| ProviderError::Response(e.to_string()))
    }
}

pub fn llm_from_config(config: &Config) -> Box<dyn LlmProvider> {
    if let Some(key) = &config.openai_api_key {
        Box::new(OpenAiLlm::new(key.clone()))
    } else if let Some(key) = &config.gemini_api_key {
        Box::new(GeminiLlm::new(key.clone()))
    } else {
        Box::new(LocalLlm)
    }
}
