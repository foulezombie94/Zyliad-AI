use zyliad_core::config::Config;

use crate::audio::{tts_from_keys, TtsProvider};
use crate::image::{ImageProvider, LocalImageProvider};
use crate::lipsync::{LipSyncProvider, LocalLipSync};
use crate::llm::{llm_from_config, LlmProvider};
use crate::router::{route, RouteDecision};
use crate::video::kling::KlingVideo;
use crate::video::veo::VeoVideo;
use crate::video::{LocalVideoProvider, VideoProvider};

pub struct ProviderRegistry {
    pub llm: Box<dyn LlmProvider>,
    pub image: Box<dyn ImageProvider>,
    pub video: Box<dyn VideoProvider>,
    pub tts: Box<dyn TtsProvider>,
    pub lipsync: Box<dyn LipSyncProvider>,
    pub route: RouteDecision,
}

impl ProviderRegistry {
    pub fn from_config(config: &Config) -> Self {
        let decision = route(config);
        let video: Box<dyn VideoProvider> = match decision.video.as_str() {
            "kling" => Box::new(KlingVideo::new(
                config.kling_api_key.clone().unwrap_or_default(),
            )),
            "veo" => Box::new(VeoVideo::new(
                config.veo_api_key.clone().unwrap_or_default(),
            )),
            _ => Box::new(LocalVideoProvider),
        };

        Self {
            llm: llm_from_config(config),
            image: Box::new(LocalImageProvider),
            video,
            tts: tts_from_keys(config.elevenlabs_api_key.clone()),
            lipsync: Box::new(LocalLipSync),
            route: decision,
        }
    }
}
