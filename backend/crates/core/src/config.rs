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
            supabase_url: env::var("SUPABASE_URL")
                .or_else(|_| env::var("NEXT_PUBLIC_SUPABASE_URL"))
                .unwrap_or_else(|_| "https://ouyimrbzcwsarlmsxlpk.supabase.co".into()),
            supabase_publishable_key: env::var("SUPABASE_PUBLISHABLE_KEY")
                .or_else(|_| env::var("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"))
                .unwrap_or_else(|_| "sb_publishable_it9vDMt-M8ZBZiY2TxST4g_jVsCJpM2".into()),
            supabase_secret_key: env::var("SUPABASE_SECRET_KEY")
                .ok()
                .filter(|v| !v.is_empty()),
            api_bind: env::var("API_BIND").unwrap_or_else(|_| "0.0.0.0:8080".into()),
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
