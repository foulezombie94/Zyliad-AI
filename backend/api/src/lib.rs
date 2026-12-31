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

use axum::http::{HeaderValue, Method};
use axum::Router;
use tower_http::cors::{Any, CorsLayer};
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

/// Browser CORS for the configured web origin. Native clients such as iOS
/// URLSession omit `Origin`; the layer still forwards those requests.
pub fn cors_layer(origin: &str) -> CorsLayer {
    CorsLayer::new()
        .allow_origin(
            origin
                .parse::<HeaderValue>()
                .unwrap_or_else(|_| HeaderValue::from_static("http://localhost:3000")),
        )
        .allow_methods([
            Method::GET,
            Method::HEAD,
            Method::POST,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers(Any)
        .expose_headers([
            axum::http::header::CONTENT_RANGE,
            axum::http::header::ACCEPT_RANGES,
            axum::http::header::CONTENT_LENGTH,
            axum::http::header::CONTENT_TYPE,
        ])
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
    let config = test_config();
    let cors = cors_layer(&config.cors_origin);
    app(build_state(config)).layer(cors)
}
