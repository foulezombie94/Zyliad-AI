//! Process configuration loaded from the environment (and `.env` / `backend/.env`).
//! Covers Supabase, API bind, local storage, FFmpeg, CORS, provider keys,
//! webhook secret, and optional R2 settings.

use std::env;
use std::path::PathBuf;

#[derive(Clone, Debug)]
pub struct Config {
    pub supabase_url: String,
    pub supabase_publishable_key: String,
    pub supabase_secret_key: Option<String>,
    pub api_bind: String,
    pub storage_dir: PathBuf,
    pub ffmpeg_path: String,
    pub cors_origin: String,
    pub openai_api_key: Option<String>,
    pub gemini_api_key: Option<String>,
    pub elevenlabs_api_key: Option<String>,
    pub kling_api_key: Option<String>,
    pub veo_api_key: Option<String>,
    pub webhook_secret: Option<String>,
    pub r2_account_id: Option<String>,
    pub r2_access_key: Option<String>,
    pub r2_secret_key: Option<String>,
    pub r2_bucket: Option<String>,
}

impl Config {
    pub fn from_env() -> anyhow::Result<Self> {
        dotenvy::from_filename(".env").ok();
        dotenvy::from_filename("backend/.env").ok();
        dotenvy::dotenv().ok();

        Ok(Self {
            supabase_url: required_env(&["SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL"])?,
            // Publishable/anon key is the `apikey` for user requests. Legacy
            // SUPABASE_ANON_KEY remains accepted so existing env files keep working.
            supabase_publishable_key: required_env(&[
                "SUPABASE_PUBLISHABLE_KEY",
                "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
                "SUPABASE_ANON_KEY",
                "NEXT_PUBLIC_SUPABASE_ANON_KEY",
            ])?,
            // Secret/service_role key stays backend-only. Used as `apikey` only
            // for system requests. Legacy SUPABASE_SERVICE_ROLE_KEY remains accepted.
            supabase_secret_key: optional_env(&[
                "SUPABASE_SECRET_KEY",
                "SUPABASE_SERVICE_ROLE_KEY",
            ]),
            api_bind: env::var("API_BIND").unwrap_or_else(|_| "127.0.0.1:8080".into()),
            storage_dir: PathBuf::from(
                env::var("STORAGE_DIR").unwrap_or_else(|_| "./storage".into()),
            ),
            ffmpeg_path: env::var("FFMPEG_PATH").unwrap_or_else(|_| "ffmpeg".into()),
            cors_origin: env::var("CORS_ORIGIN").unwrap_or_else(|_| "http://localhost:3000".into()),
            openai_api_key: env::var("OPENAI_API_KEY").ok().filter(|v| !v.is_empty()),
            gemini_api_key: env::var("GEMINI_API_KEY").ok().filter(|v| !v.is_empty()),
            elevenlabs_api_key: env::var("ELEVENLABS_API_KEY")
                .ok()
                .filter(|v| !v.is_empty()),
            kling_api_key: env::var("KLING_API_KEY").ok().filter(|v| !v.is_empty()),
            veo_api_key: env::var("VEO_API_KEY").ok().filter(|v| !v.is_empty()),
            webhook_secret: env::var("WEBHOOK_SECRET").ok().filter(|v| !v.is_empty()),
            r2_account_id: env::var("R2_ACCOUNT_ID").ok().filter(|v| !v.is_empty()),
            r2_access_key: env::var("R2_ACCESS_KEY").ok().filter(|v| !v.is_empty()),
            r2_secret_key: env::var("R2_SECRET_KEY").ok().filter(|v| !v.is_empty()),
            r2_bucket: env::var("R2_BUCKET").ok().filter(|v| !v.is_empty()),
        })
    }
}

fn required_env(keys: &[&str]) -> anyhow::Result<String> {
    optional_env(keys).ok_or_else(|| anyhow::anyhow!("{} is required", keys[0]))
}

fn optional_env(keys: &[&str]) -> Option<String> {
    for key in keys {
        if let Ok(value) = env::var(key) {
            let trimmed = value.trim();
            if !trimmed.is_empty() {
                return Some(trimmed.to_string());
            }
        }
    }
    None
}
