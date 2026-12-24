use serde_json::json;
use uuid::Uuid;

use crate::error::{AppError, AppResult};
use crate::models::CreditEntry;
use crate::supabase::{eq, order_desc, select_all, Supabase};

pub async fn current_balance(
    supabase: &Supabase,
    token: &str,
    workspace_id: Uuid,
) -> AppResult<f64> {
    let rows: Vec<CreditEntry> = supabase
        .select(
            token,
            "credit_ledger",
            &format!(
                "{}&{}&{}",
                select_all(),
                eq("workspace_id", workspace_id),
                order_desc("created_at")
            ),
        )
        .await?;
    Ok(rows.first().map(|e| e.balance_after).unwrap_or(0.0))
}

pub async fn append_entry(
    supabase: &Supabase,
    token: &str,
    workspace_id: Uuid,
    generation_id: Option<Uuid>,
    entry_type: &str,
    amount: f64,
    idempotency_key: &str,
) -> AppResult<f64> {
    let balance = current_balance(supabase, token, workspace_id).await?;
    let next = balance + amount;
    let result = supabase
        .insert::<serde_json::Value>(
            token,
            "credit_ledger",
            json!({
                "workspace_id": workspace_id,
                "generation_id": generation_id,
                "entry_type": entry_type,
                "amount": amount,
                "balance_after": next,
                "idempotency_key": idempotency_key
            }),
        )
        .await;

    match result {
        Ok(_) => Ok(next),
        Err(AppError::BadRequest(message))
            if message.contains("duplicate") || message.contains("23505") =>
        {
            current_balance(supabase, token, workspace_id).await
        }
        Err(err) => Err(err),
    }
}

pub async fn reserve(
    supabase: &Supabase,
    token: &str,
    workspace_id: Uuid,
    generation_id: Uuid,
    amount: f64,
) -> AppResult<f64> {
    append_entry(
        supabase,
        token,
        workspace_id,
        Some(generation_id),
        "reserve",
        -amount,
        &format!("reserve-{generation_id}"),
    )
    .await
}

pub async fn capture(
    supabase: &Supabase,
    token: &str,
    workspace_id: Uuid,
    generation_id: Uuid,
    reserved: f64,
    actual: f64,
) -> AppResult<f64> {
    let _ = append_entry(
        supabase,
        token,
        workspace_id,
        Some(generation_id),
        "capture",
        0.0,
        &format!("capture-{generation_id}"),
    )
    .await?;

    let delta = reserved - actual;
    if delta.abs() > f64::EPSILON {
        append_entry(
            supabase,
            token,
            workspace_id,
            Some(generation_id),
            if delta > 0.0 { "refund" } else { "adjustment" },
            delta,
            &format!("settle-{generation_id}"),
        )
        .await
    } else {
        current_balance(supabase, token, workspace_id).await
    }
}

pub async fn refund_reservation(
    supabase: &Supabase,
    token: &str,
    workspace_id: Uuid,
    generation_id: Uuid,
    reserved: f64,
) -> AppResult<f64> {
    append_entry(
        supabase,
        token,
        workspace_id,
        Some(generation_id),
        "refund",
        reserved,
        &format!("refund-{generation_id}"),
    )
    .await
}
