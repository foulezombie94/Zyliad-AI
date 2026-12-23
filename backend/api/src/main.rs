mod ask;
mod characters;
mod routes;
mod series;
mod theme;
mod sse;
mod state;

use std::net::SocketAddr;
use std::sync::Arc;

use axum::http::{HeaderValue, Method};
use tower_http::cors::{Any, CorsLayer};
use tracing_subscriber::EnvFilter;
use zyliad_core::config::Config;
use zyliad_core::supabase::Supabase;

use crate::state::AppState;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::from_default_env().add_directive("info".parse()?))
        .init();

    let config = Config::from_env()?;
    std::fs::create_dir_all(&config.storage_dir)?;
    let state = Arc::new(AppState {
        supabase: Supabase::new(&config),
        config: config.clone(),
    });

    let cors = CorsLayer::new()
        .allow_origin(
            config
                .cors_origin
                .parse::<HeaderValue>()
                .unwrap_or_else(|_| HeaderValue::from_static("http://localhost:3000")),
        )
        .allow_methods([Method::GET, Method::POST, Method::PATCH, Method::DELETE, Method::OPTIONS])
        .allow_headers(Any);

    let app = routes::router(state)
        .layer(cors)
        .layer(axum::extract::DefaultBodyLimit::max(8 * 1024 * 1024));
    let addr: SocketAddr = config.api_bind.parse()?;
    tracing::info!("Zyliad API listening on {addr}");
    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;
    Ok(())
}
