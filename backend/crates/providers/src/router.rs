use zyliad_core::config::Config;

#[derive(Debug, Clone)]
pub struct RouteDecision {
    pub llm: String,
    pub image: String,
    pub video: String,
    pub tts: String,
    pub lipsync: String,
}

pub fn route(config: &Config) -> RouteDecision {
    RouteDecision {
        llm: if config.openai_api_key.is_some() {
            "openai".into()
        } else if config.gemini_api_key.is_some() {
            "gemini".into()
        } else {
            "local".into()
        },
        image: "local".into(),
        video: if config.kling_api_key.is_some() {
            "kling".into()
        } else if config.veo_api_key.is_some() {
            "veo".into()
        } else {
            "local".into()
        },
        tts: if config.elevenlabs_api_key.is_some() {
            "elevenlabs".into()
        } else {
            "windows".into()
        },
        lipsync: "local-align".into(),
    }
}

pub fn video_supports(provider: &str, duration_seconds: u32, aspect_ratio: &str) -> bool {
    match provider {
        "kling" => duration_seconds <= 10 && matches!(aspect_ratio, "9:16" | "16:9" | "1:1"),
        "veo" => duration_seconds <= 8 && matches!(aspect_ratio, "9:16" | "16:9"),
        _ => true,
    }
}
