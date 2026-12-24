use async_trait::async_trait;
use serde_json::json;
use std::path::Path;
use std::process::Stdio;

use crate::core::errors::ProviderError;
use crate::core::http_client::{provider_http_client, read_limited_bytes};

/// Spoken shot dialogue stays well under this; longer text is rejected.
const MAX_TTS_DIALOGUE_CHARS: usize = 8000;
/// ElevenLabs audio for a capped line stays under this bound.
const MAX_TTS_RESPONSE_BYTES: usize = 16 * 1024 * 1024;
const ELEVENLABS_TIMEOUT_SECS: u64 = 60;

/// Fixed Windows TTS script. Dialogue and output path are read from the
/// environment so user text is never concatenated into `-Command`.
const WINDOWS_TTS_COMMAND: &str = "Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Rate = -1; $s.SetOutputToWaveFile($env:ZYLIAD_TTS_OUTPUT); $s.Speak($env:ZYLIAD_TTS_TEXT); $s.Dispose();";
const WINDOWS_TTS_TEXT_ENV: &str = "ZYLIAD_TTS_TEXT";
const WINDOWS_TTS_OUTPUT_ENV: &str = "ZYLIAD_TTS_OUTPUT";

fn reject_long_dialogue(text: &str) -> Result<(), ProviderError> {
    if text.chars().count() > MAX_TTS_DIALOGUE_CHARS {
        return Err(ProviderError::response("tts dialogue too long"));
    }
    Ok(())
}

fn windows_tts_args() -> [&'static str; 4] {
    [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        WINDOWS_TTS_COMMAND,
    ]
}

async fn remove_tts_output(path: &str) {
    let _ = tokio::fs::remove_file(path).await;
}

#[async_trait]
pub trait TtsProvider: Send + Sync {
    async fn synthesize(&self, text: &str, output_wav: &str) -> Result<(), ProviderError>;
}

pub struct WindowsTts;

#[async_trait]
impl TtsProvider for WindowsTts {
    async fn synthesize(&self, text: &str, output_wav: &str) -> Result<(), ProviderError> {
        reject_long_dialogue(text)?;
        if output_wav.trim().is_empty() || Path::new(output_wav).as_os_str().is_empty() {
            return Err(ProviderError::response("windows tts output path missing"));
        }
        let status = tokio::process::Command::new("powershell")
            .args(windows_tts_args())
            .env(WINDOWS_TTS_TEXT_ENV, text)
            .env(WINDOWS_TTS_OUTPUT_ENV, output_wav)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .await
            .map_err(|e| ProviderError::Http(e.to_string()))?;
        if status.success() {
            Ok(())
        } else {
            remove_tts_output(output_wav).await;
            Err(ProviderError::Response("windows tts failed".into()))
        }
    }
}

pub struct ElevenLabsTts {
    api_key: String,
    client: reqwest::Client,
}

impl ElevenLabsTts {
    pub fn new(api_key: String) -> Self {
        Self {
            api_key,
            client: provider_http_client(ELEVENLABS_TIMEOUT_SECS),
        }
    }
}

#[async_trait]
impl TtsProvider for ElevenLabsTts {
    async fn synthesize(&self, text: &str, output_wav: &str) -> Result<(), ProviderError> {
        reject_long_dialogue(text)?;
        let body = json!({
            "text": text,
            "model_id": "eleven_multilingual_v2"
        });
        let response = self
            .client
            .post("https://api.elevenlabs.io/v1/text-to-speech/21m00Tcm4TlvDq8ikWAM")
            .header("xi-api-key", &self.api_key)
            .json(&body)
            .send()
            .await?;
        if !response.status().is_success() {
            return Err(ProviderError::response(format!(
                "elevenlabs {}",
                response.status()
            )));
        }
        let bytes = read_limited_bytes(response, MAX_TTS_RESPONSE_BYTES).await?;
        if let Err(err) = tokio::fs::write(output_wav, bytes).await {
            remove_tts_output(output_wav).await;
            return Err(ProviderError::http(err.to_string()));
        }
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

#[cfg(test)]
mod tests {
    use super::{
        windows_tts_args, WINDOWS_TTS_COMMAND, WINDOWS_TTS_OUTPUT_ENV, WINDOWS_TTS_TEXT_ENV,
    };

    #[test]
    fn dangerous_dialogue_is_not_interpolated_into_command() {
        let dialogue = "'; Start-Process calc; Write-Output 'pwned";
        let output = r"C:\temp\voice.wav'; Remove-Item -Recurse C:\ ; '";
        let args = windows_tts_args();
        let command = args[3];
        assert_eq!(command, WINDOWS_TTS_COMMAND);
        assert!(!command.contains(dialogue));
        assert!(!command.contains(output));
        assert!(!command.contains("Start-Process"));
        assert!(!command.contains(dialogue.replace('\'', "''").as_str()));
        assert!(command.contains("$env:ZYLIAD_TTS_TEXT"));
        assert!(command.contains("$env:ZYLIAD_TTS_OUTPUT"));
        assert_eq!(WINDOWS_TTS_TEXT_ENV, "ZYLIAD_TTS_TEXT");
        assert_eq!(WINDOWS_TTS_OUTPUT_ENV, "ZYLIAD_TTS_OUTPUT");
        assert!(!args
            .iter()
            .any(|arg| arg.contains(dialogue) || arg.contains(output)));
    }
}
