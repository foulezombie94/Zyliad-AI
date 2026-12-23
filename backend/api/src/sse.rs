use std::convert::Infallible;
use std::sync::Arc;
use std::time::Duration;

use axum::extract::{Path, Query, State};
use axum::response::sse::{Event, KeepAlive, Sse};
use futures::stream::{self, Stream};
use serde::Deserialize;
use uuid::Uuid;
use zyliad_core::models::{Generation, ProgressEvent};
use zyliad_core::supabase::{eq, select_all};

use crate::state::AppState;

#[derive(Deserialize)]
pub struct TokenQuery {
    pub access_token: Option<String>,
}

pub async fn generation_events(
    State(state): State<Arc<AppState>>,
    Path(generation_id): Path<Uuid>,
    Query(query): Query<TokenQuery>,
) -> Result<Sse<impl Stream<Item = Result<Event, Infallible>>>, (axum::http::StatusCode, String)> {
    let token = query
        .access_token
        .ok_or((axum::http::StatusCode::UNAUTHORIZED, "missing token".into()))?;
    state
        .supabase
        .user_from_token(&token)
        .await
        .map_err(|e| (axum::http::StatusCode::UNAUTHORIZED, e.to_string()))?;

    let stream = stream::unfold((state, token, generation_id, false), |mut ctx| async move {
        if ctx.3 {
            return None;
        }
        tokio::time::sleep(Duration::from_millis(900)).await;
        let rows: Vec<Generation> = ctx
            .0
            .supabase
            .select(
                &ctx.1,
                "generations",
                &format!("{}&{}", select_all(), eq("id", ctx.2)),
            )
            .await
            .unwrap_or_default();
        let generation = rows.into_iter().next();
        let event = if let Some(generation) = generation {
            let done = matches!(generation.status.as_str(), "completed" | "failed" | "cancelled");
            ctx.3 = done;
            ProgressEvent {
                event: "generation.progress".into(),
                generation_id: generation.id,
                status: generation.status.clone(),
                progress: zyliad_core::models::ProgressCount {
                    completed: generation.progress_completed,
                    total: generation.progress_total.max(1),
                },
                message: generation
                    .current_step
                    .unwrap_or_else(|| generation.status.clone()),
            }
        } else {
            ctx.3 = true;
            ProgressEvent {
                event: "generation.progress".into(),
                generation_id: ctx.2,
                status: "failed".into(),
                progress: zyliad_core::models::ProgressCount {
                    completed: 0,
                    total: 1,
                },
                message: "Génération introuvable".into(),
            }
        };
        let payload = serde_json::to_string(&event).unwrap_or_else(|_| "{}".into());
        Some((
            Ok(Event::default().event("generation.progress").data(payload)),
            ctx,
        ))
    });

    Ok(Sse::new(stream).keep_alive(KeepAlive::default()))
}
