use async_trait::async_trait;
use serde_json::json;

use crate::core::errors::ProviderError;

#[async_trait]
pub trait TtsProvider: Send + Sync {
    async fn synthesize(&self, text: &str, output_wav: &str) -> Result<(), ProviderError>;
}

pub struct WindowsTts;

#[async_trait]
impl TtsProvider for WindowsTts {
    async fn synthesize(&self, text: &str, output_wav: &str) -> Result<(), ProviderError> {
        let escaped = text.replace('\'', "''");
        let output = output_wav.replace('\'', "''");
        let script = format!(
            "Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Rate = -1; $s.SetOutputToWaveFile('{output}'); $s.Speak('{escaped}'); $s.Dispose();"
        );
        let status = tokio::process::Command::new("powershell")
            .args(["-NoProfile", "-Command", &script])
            .status()
            .await
            .map_err(|e| ProviderError::Http(e.to_string()))?;
        if status.success() {
            Ok(())
        } else {
            Err(ProviderError::Response("windows tts failed".into()))
        }
    }
}

pub struct ElevenLabsTts {
    api_key: String,
}

impl ElevenLabsTts {
    pub fn new(api_key: String) -> Self {
        Self { api_key }
    }
}

#[async_trait]
impl TtsProvider for ElevenLabsTts {
    async fn synthesize(&self, text: &str, output_wav: &str) -> Result<(), ProviderError> {
        let body = json!({
            "text": text,
            "model_id": "eleven_multilingual_v2"
        });
        let response = reqwest::Client::new()
            .post("https://api.elevenlabs.io/v1/text-to-speech/21m00Tcm4TlvDq8ikWAM")
            .header("xi-api-key", &self.api_key)
            .json(&body)
            .send()
            .await?;
        if !response.status().is_success() {
            return Err(ProviderError::Response(format!(
                "elevenlabs {}",
                response.status()
            )));
        }
        let bytes = response.bytes().await?.to_vec();
        tokio::fs::write(output_wav, bytes)
            .await
            .map_err(|e| ProviderError::Http(e.to_string()))?;
        Ok(())
    }
}

pub fn tts_from_keys(elevenlabs: Option<String>) -> Box<dyn TtsProvider> {
    if let Some(key) = elevenlabs {
        Box::new(ElevenLabsTts::new(key))
    } else {
        Box::new(WindowsTts)
    }
}
