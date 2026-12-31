use std::net::SocketAddr;

use tracing_subscriber::EnvFilter;
use zyliad_api::{app, build_state, cors_layer, spawn_editor_poller};
use zyliad_core::config::Config;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::from_default_env().add_directive("info".parse()?))
        .init();

    let config = Config::from_env()?;
    std::fs::create_dir_all(&config.storage_dir)?;
    let state = build_state(config.clone());

    let cors = cors_layer(&config.cors_origin);

    spawn_editor_poller(state.clone());
    let app = app(state).layer(cors);
    let addr: SocketAddr = config.api_bind.parse()?;
    tracing::info!("Zyliad API listening on {addr}");
    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;
    Ok(())
}
