pub(crate) mod editor;
pub(crate) mod playback_tickets;
pub(crate) mod routes;
pub mod state;

pub use editor::spawn_editor_poller;

mod ask;
mod characters;
mod http_range_stream;
mod series;
mod sse;
mod theme;

use std::sync::Arc;

use axum::Router;
use zyliad_core::config::Config;
use zyliad_core::supabase::Supabase;

use crate::state::AppState;

pub fn build_state(config: Config) -> Arc<AppState> {
    Arc::new(AppState {
        supabase: Supabase::new(&config),
        config,
        editor: Arc::new(editor::EditorHub::new()),
        tickets: playback_tickets::TicketHub::new(),
    })
}

pub fn app(state: Arc<AppState>) -> Router {
    routes::router(state).layer(axum::extract::DefaultBodyLimit::max(80 * 1024 * 1024))
}

/// Isolated config for router tests. Points at a discard port so a missing
/// mock cannot reach a hosted project.
pub fn test_config() -> Config {
    Config {
        supabase_url: "http://127.0.0.1:9".into(),
        supabase_publishable_key: "test-publishable-key".into(),
        supabase_secret_key: None,
        api_bind: "127.0.0.1:0".into(),
        storage_dir: std::env::temp_dir().join("zyliad-api-test"),
        ffmpeg_path: "ffmpeg".into(),
        cors_origin: "http://localhost:3000".into(),
        openai_api_key: None,
        gemini_api_key: None,
        elevenlabs_api_key: None,
        kling_api_key: None,
        veo_api_key: None,
        webhook_secret: None,
        r2_account_id: None,
        r2_access_key: None,
        r2_secret_key: None,
        r2_bucket: None,
    }
}

pub fn test_app() -> Router {
    app(build_state(test_config()))
}
