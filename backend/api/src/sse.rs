use std::convert::Infallible;
use std::sync::Arc;
use std::time::Duration;

use axum::extract::{Path, Query, State};
use axum::http::HeaderMap;
use axum::response::sse::{Event, KeepAlive, Sse};
use axum::Json;
use futures::stream::{self, Stream};
use serde::Deserialize;
use serde_json::json;
use uuid::Uuid;
use zyliad_core::models::{Generation, ProgressEvent};
use zyliad_core::supabase::{eq, select_all};

use crate::routes::{auth, load_generation, workspace_for, ApiError};
use crate::state::AppState;

#[derive(Deserialize)]
pub struct EventQuery {
    pub ticket: Option<String>,
    pub access_token: Option<String>,
}

pub async fn generation_events_ticket(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(generation_id): Path<Uuid>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    let generation = load_generation(&state, &token, generation_id).await?;
    let workspace = workspace_for(&state, &token, user.id).await?;
    if generation.workspace_id != workspace.id {
        return Err(
            zyliad_core::error::AppError::Forbidden("Génération inaccessible.".into()).into(),
        );
    }
    let ticket = state
        .tickets
        .issue_sse(generation.id, user.id, generation.workspace_id, token)
        .await;
    Ok(Json(json!({
        "ticket": ticket,
        "expires_in": 60,
        "url": sse_events_url(generation.id, &ticket)
    })))
}

fn sse_events_url(generation_id: Uuid, ticket: &str) -> String {
    format!("/v1/generations/{generation_id}/events?ticket={ticket}")
}

pub async fn generation_events(
    State(state): State<Arc<AppState>>,
    Path(generation_id): Path<Uuid>,
    Query(query): Query<EventQuery>,
) -> Result<Sse<impl Stream<Item = Result<Event, Infallible>>>, (axum::http::StatusCode, String)> {
    if query.access_token.is_some() {
        return Err((
            axum::http::StatusCode::UNAUTHORIZED,
            "access_token query is not accepted".into(),
        ));
    }
    let ticket = query.ticket.ok_or((
        axum::http::StatusCode::UNAUTHORIZED,
        "missing ticket".into(),
    ))?;
    if ticket.trim().is_empty() {
        return Err((
            axum::http::StatusCode::UNAUTHORIZED,
            "invalid ticket".into(),
        ));
    }
    let redeemed = state
        .tickets
        .redeem_sse(&ticket, generation_id)
        .await
        .ok_or((
            axum::http::StatusCode::UNAUTHORIZED,
            "invalid ticket".into(),
        ))?;
    if redeemed.generation_id != generation_id
        || redeemed.user_id.is_nil()
        || redeemed.workspace_id.is_nil()
        || redeemed.access_token.is_empty()
    {
        return Err((
            axum::http::StatusCode::UNAUTHORIZED,
            "invalid ticket".into(),
        ));
    }
    let token = redeemed.access_token;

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
            let done = matches!(
                generation.status.as_str(),
                "completed" | "failed" | "cancelled"
            );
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

#[cfg(test)]
mod tests {
    use super::{sse_events_url, EventQuery};
    use uuid::Uuid;

    #[test]
    fn sse_url_uses_ticket_query_without_jwt() {
        let generation = Uuid::nil();
        let url = sse_events_url(generation, "ticket-1");
        assert!(url.contains("ticket=ticket-1"));
        assert!(!url.contains("access_token"));
        assert!(!url.to_ascii_lowercase().contains("bearer"));
    }

    #[test]
    fn sse_query_keeps_access_token_optional_and_unused() {
        let query = EventQuery {
            ticket: Some("ticket-1".into()),
            access_token: None,
        };
        assert_eq!(query.ticket.as_deref(), Some("ticket-1"));
        assert!(query.access_token.is_none());
    }
}
