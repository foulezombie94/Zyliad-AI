use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;

use crate::error::{AppError, AppResult};
use crate::supabase::{eq, Supabase};

const LEDGER_PAGE_SIZE: usize = 1000;
const RESERVE_RPC: &str = "reserve_workspace_credits";
const APPEND_RPC: &str = "append_workspace_credit";

#[derive(Debug, Deserialize)]
struct AmountRow {
    amount: f64,
}

#[derive(Debug, Deserialize)]
struct IdRow {
    #[allow(dead_code)]
    id: Uuid,
}

pub async fn current_balance(
    supabase: &Supabase,
    token: &str,
    workspace_id: Uuid,
) -> AppResult<f64> {
    let read_token = ledger_read_token(supabase, token);
    let mut offset = 0usize;
    let mut total = 0.0;
    loop {
        let rows: Vec<AmountRow> = supabase
            .select(
                read_token,
                "credit_ledger",
                &format!(
                    "select=amount&{}&limit={LEDGER_PAGE_SIZE}&offset={offset}",
                    eq("workspace_id", workspace_id)
                ),
            )
            .await?;
        let page_len = rows.len();
        for row in rows {
            total += row.amount;
        }
        if page_len < LEDGER_PAGE_SIZE {
            break;
        }
        offset += LEDGER_PAGE_SIZE;
    }
    Ok(total)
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
    if ledger_has_key(supabase, token, idempotency_key).await? {
        return current_balance(supabase, token, workspace_id).await;
    }

    let Some(service_token) = supabase.service_token() else {
        return append_entry_local(
            supabase,
            token,
            workspace_id,
            generation_id,
            entry_type,
            amount,
            idempotency_key,
        )
        .await;
    };

    match supabase
        .rpc::<Value>(
            service_token,
            APPEND_RPC,
            json!({
                "p_workspace_id": workspace_id,
                "p_generation_id": generation_id,
                "p_entry_type": entry_type,
                "p_amount": amount,
                "p_idempotency_key": idempotency_key
            }),
        )
        .await
    {
        Ok(_) => current_balance(supabase, token, workspace_id).await,
        Err(AppError::Conflict(_)) => current_balance(supabase, token, workspace_id).await,
        Err(err) => {
            if ledger_has_key(supabase, token, idempotency_key).await? {
                current_balance(supabase, token, workspace_id).await
            } else {
                let latest = current_balance(supabase, token, workspace_id).await?;
                if amount < 0.0 && latest < -amount {
                    Err(AppError::Conflict("Crédits insuffisants.".into()))
                } else {
                    Err(err)
                }
            }
        }
    }
}

pub async fn reserve(
    supabase: &Supabase,
    token: &str,
    workspace_id: Uuid,
    generation_id: Uuid,
    amount: f64,
) -> AppResult<f64> {
    if !amount.is_finite() || amount <= 0.0 {
        return Err(AppError::BadRequest(
            "Montant de réservation invalide.".into(),
        ));
    }

    let Some(service_token) = supabase.service_token() else {
        return append_entry_local(
            supabase,
            token,
            workspace_id,
            Some(generation_id),
            "reserve",
            -amount,
            &format!("reserve-{generation_id}"),
        )
        .await;
    };

    let idempotency_key = format!("reserve-{generation_id}");
    if ledger_has_key(supabase, token, &idempotency_key).await? {
        return current_balance(supabase, token, workspace_id).await;
    }

    let balance = current_balance(supabase, token, workspace_id).await?;
    if balance < amount {
        return Err(AppError::Conflict("Crédits insuffisants.".into()));
    }

    match supabase
        .rpc::<Value>(
            service_token,
            RESERVE_RPC,
            json!({
                "p_workspace_id": workspace_id,
                "p_generation_id": generation_id,
                "p_amount": amount,
                "p_idempotency_key": idempotency_key
            }),
        )
        .await
    {
        Ok(_) => current_balance(supabase, token, workspace_id).await,
        Err(AppError::Conflict(_)) => current_balance(supabase, token, workspace_id).await,
        Err(err) => {
            if ledger_has_key(supabase, token, &idempotency_key).await? {
                current_balance(supabase, token, workspace_id).await
            } else {
                let latest = current_balance(supabase, token, workspace_id).await?;
                if latest < amount {
                    Err(AppError::Conflict("Crédits insuffisants.".into()))
                } else {
                    Err(err)
                }
            }
        }
    }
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

fn ledger_read_token<'a>(supabase: &'a Supabase, token: &'a str) -> &'a str {
    supabase.service_token().unwrap_or(token)
}

async fn append_entry_local(
    supabase: &Supabase,
    token: &str,
    workspace_id: Uuid,
    generation_id: Option<Uuid>,
    entry_type: &str,
    amount: f64,
    idempotency_key: &str,
) -> AppResult<f64> {
    if ledger_has_key(supabase, token, idempotency_key).await? {
        return current_balance(supabase, token, workspace_id).await;
    }
    let balance = current_balance(supabase, token, workspace_id).await?;
    let next = balance + amount;
    if next < 0.0 {
        return Err(AppError::Conflict("Crédits insuffisants.".into()));
    }
    match supabase
        .insert::<Value>(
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
        .await
    {
        Ok(_) => current_balance(supabase, token, workspace_id).await,
        Err(AppError::Conflict(_)) => current_balance(supabase, token, workspace_id).await,
        Err(err) => Err(err),
    }
}

async fn ledger_has_key(
    supabase: &Supabase,
    token: &str,
    idempotency_key: &str,
) -> AppResult<bool> {
    let rows: Vec<IdRow> = supabase
        .select(
            ledger_read_token(supabase, token),
            "credit_ledger",
            &format!(
                "select=id&{}&limit=1",
                eq("idempotency_key", idempotency_key)
            ),
        )
        .await?;
    Ok(!rows.is_empty())
}
