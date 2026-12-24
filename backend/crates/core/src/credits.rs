use std::sync::atomic::{AtomicBool, Ordering};

use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;

use crate::error::{AppError, AppResult};
use crate::supabase::{eq, Supabase};

const LEDGER_PAGE_SIZE: usize = 1000;
const RESERVE_RPC: &str = "reserve_workspace_credits";
const APPEND_RPC: &str = "append_workspace_credit";
const CAPTURE_RPC: &str = "capture_generation_credits";
const REFUND_RPC: &str = "refund_generation_credits";

static CAPTURE_RPC_MISSING: AtomicBool = AtomicBool::new(false);
static REFUND_RPC_MISSING: AtomicBool = AtomicBool::new(false);

/// Fixed generation hold used when a reserve ledger row exists but the
/// generation `reserved_credits` column is still the insert default of 0.
pub const DEFAULT_RESERVE_CREDITS: f64 = 24.0;

#[derive(Debug, Deserialize)]
struct AmountRow {
    amount: f64,
}

#[derive(Debug, Deserialize)]
struct IdRow {
    #[allow(dead_code)]
    id: Uuid,
}

#[derive(Debug, Deserialize)]
struct StatusRow {
    status: String,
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

    // Local user-token insert is allowed only when the service token is absent.
    // Live `authenticated` grants on `credit_ledger` are SELECT-only, so that
    // insert is rejected and append_entry_local fails closed.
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

    // Same local fallback as append_entry: only without a service token, and
    // only if the user-token insert actually lands. A SELECT-only grant must
    // not be treated as a successful reservation.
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
    if capture_blocked(
        generation_status(supabase, token, generation_id)
            .await?
            .as_deref(),
        ledger_has_key(supabase, token, &refund_key(generation_id)).await?,
    ) {
        return current_balance(supabase, token, workspace_id).await;
    }

    let reserved = resolve_capture_reserved(
        reserved,
        ledger_reserved_amount(supabase, token, generation_id).await?,
    );
    let actual = if actual.is_finite() && actual >= 0.0 {
        actual
    } else {
        reserved
    };

    if let Some(service_token) = supabase.service_token() {
        if !CAPTURE_RPC_MISSING.load(Ordering::Relaxed) {
            match supabase
                .rpc::<Value>(
                    service_token,
                    CAPTURE_RPC,
                    json!({
                        "p_workspace_id": workspace_id,
                        "p_generation_id": generation_id,
                        "p_reserved": reserved,
                        "p_actual": actual
                    }),
                )
                .await
            {
                Ok(_) => return current_balance(supabase, token, workspace_id).await,
                Err(err) if generation_credit_rpc_missing(&err) => {
                    CAPTURE_RPC_MISSING.store(true, Ordering::Relaxed);
                }
                Err(err) => {
                    if ledger_has_key(supabase, token, &capture_key(generation_id)).await?
                        && settle_complete(supabase, token, generation_id, reserved, actual).await?
                    {
                        return current_balance(supabase, token, workspace_id).await;
                    }
                    return Err(err);
                }
            }
        }
    }

    capture_with_append(
        supabase,
        token,
        workspace_id,
        generation_id,
        reserved,
        actual,
    )
    .await
}

pub async fn refund_reservation(
    supabase: &Supabase,
    token: &str,
    workspace_id: Uuid,
    generation_id: Uuid,
    reserved: f64,
) -> AppResult<f64> {
    let status = generation_status(supabase, token, generation_id).await?;
    let captured = ledger_has_key(supabase, token, &capture_key(generation_id)).await?
        || ledger_has_key(supabase, token, &settle_key(generation_id)).await?;
    if refund_blocked(status.as_deref(), captured) {
        return current_balance(supabase, token, workspace_id).await;
    }

    if ledger_has_key(supabase, token, &refund_key(generation_id)).await? {
        return current_balance(supabase, token, workspace_id).await;
    }

    let ledger_reserved = ledger_reserved_amount(supabase, token, generation_id).await?;
    let has_reserve = ledger_reserved.is_some()
        || ledger_has_key(supabase, token, &reserve_key(generation_id)).await?;
    let Some(amount) = resolve_refund_amount(Some(reserved), ledger_reserved, has_reserve) else {
        return current_balance(supabase, token, workspace_id).await;
    };

    if let Some(service_token) = supabase.service_token() {
        if !REFUND_RPC_MISSING.load(Ordering::Relaxed) {
            match supabase
                .rpc::<Value>(
                    service_token,
                    REFUND_RPC,
                    json!({
                        "p_workspace_id": workspace_id,
                        "p_generation_id": generation_id,
                        "p_amount": amount
                    }),
                )
                .await
            {
                Ok(_) => return current_balance(supabase, token, workspace_id).await,
                Err(err) if generation_credit_rpc_missing(&err) => {
                    REFUND_RPC_MISSING.store(true, Ordering::Relaxed);
                }
                Err(err) => {
                    if ledger_has_key(supabase, token, &refund_key(generation_id)).await? {
                        return current_balance(supabase, token, workspace_id).await;
                    }
                    return Err(err);
                }
            }
        }
    }

    append_entry(
        supabase,
        token,
        workspace_id,
        Some(generation_id),
        "refund",
        amount,
        &refund_key(generation_id),
    )
    .await
}

/// Positive reserved amount from `reserve-{generation_id}`, if that row exists.
pub async fn ledger_reserved_amount(
    supabase: &Supabase,
    token: &str,
    generation_id: Uuid,
) -> AppResult<Option<f64>> {
    let rows: Vec<AmountRow> = supabase
        .select(
            ledger_read_token(supabase, token),
            "credit_ledger",
            &format!(
                "select=amount&{}&limit=1",
                eq("idempotency_key", reserve_key(generation_id))
            ),
        )
        .await?;
    Ok(rows
        .into_iter()
        .next()
        .and_then(|row| positive_amount(row.amount.abs())))
}

pub async fn generation_status(
    supabase: &Supabase,
    token: &str,
    generation_id: Uuid,
) -> AppResult<Option<String>> {
    let rows: Vec<StatusRow> = supabase
        .select(
            ledger_read_token(supabase, token),
            "generations",
            &format!("select=status&{}&limit=1", eq("id", generation_id)),
        )
        .await?;
    Ok(rows.into_iter().next().map(|row| row.status))
}

/// Prefer the ledger hold. `reserved_credits = 0` is the insert default and is
/// stale until the generation row is updated after a successful reserve.
pub fn resolve_refund_amount(
    reserved_credits: Option<f64>,
    ledger_reserved: Option<f64>,
    has_reserve_row: bool,
) -> Option<f64> {
    if let Some(amount) = ledger_reserved.and_then(positive_amount) {
        return Some(amount);
    }
    if !has_reserve_row {
        return None;
    }
    reserved_credits
        .and_then(positive_amount)
        .or(Some(DEFAULT_RESERVE_CREDITS))
}

pub fn resolve_capture_reserved(reserved: f64, ledger_reserved: Option<f64>) -> f64 {
    if let Some(amount) = ledger_reserved.and_then(positive_amount) {
        return amount;
    }
    positive_amount(reserved).unwrap_or(DEFAULT_RESERVE_CREDITS)
}

pub fn settle_delta(reserved: f64, actual: f64) -> f64 {
    reserved - actual
}

pub fn capture_blocked(status: Option<&str>, refunded: bool) -> bool {
    refunded || matches!(status, Some("cancelled" | "failed"))
}

/// PostgREST maps a missing RPC to NotFound. Live databases without
/// `capture_generation_credits` / `refund_generation_credits` keep the
/// append_workspace_credit fallback.
pub fn generation_credit_rpc_missing(err: &AppError) -> bool {
    if matches!(err, AppError::NotFound(_)) {
        return true;
    }
    let lower = err.to_string().to_ascii_lowercase();
    lower.contains("not found")
        || lower.contains("could not find the function")
        || lower.contains("pgrst202")
}

pub fn refund_blocked(status: Option<&str>, captured: bool) -> bool {
    captured || status == Some("completed")
}

fn positive_amount(amount: f64) -> Option<f64> {
    if amount.is_finite() && amount > 0.0 {
        Some(amount)
    } else {
        None
    }
}

fn reserve_key(generation_id: Uuid) -> String {
    format!("reserve-{generation_id}")
}

fn capture_key(generation_id: Uuid) -> String {
    format!("capture-{generation_id}")
}

fn settle_key(generation_id: Uuid) -> String {
    format!("settle-{generation_id}")
}

fn refund_key(generation_id: Uuid) -> String {
    format!("refund-{generation_id}")
}

async fn capture_with_append(
    supabase: &Supabase,
    token: &str,
    workspace_id: Uuid,
    generation_id: Uuid,
    reserved: f64,
    actual: f64,
) -> AppResult<f64> {
    append_entry(
        supabase,
        token,
        workspace_id,
        Some(generation_id),
        "capture",
        0.0,
        &capture_key(generation_id),
    )
    .await?;

    let delta = settle_delta(reserved, actual);
    if delta.abs() > f64::EPSILON {
        append_entry(
            supabase,
            token,
            workspace_id,
            Some(generation_id),
            if delta > 0.0 { "refund" } else { "adjustment" },
            delta,
            &settle_key(generation_id),
        )
        .await
    } else {
        current_balance(supabase, token, workspace_id).await
    }
}

async fn settle_complete(
    supabase: &Supabase,
    token: &str,
    generation_id: Uuid,
    reserved: f64,
    actual: f64,
) -> AppResult<bool> {
    if settle_delta(reserved, actual).abs() <= f64::EPSILON {
        return Ok(true);
    }
    ledger_has_key(supabase, token, &settle_key(generation_id)).await
}

fn ledger_read_token<'a>(supabase: &'a Supabase, token: &'a str) -> &'a str {
    supabase.service_token().unwrap_or(token)
}

/// User-token `credit_ledger` insert. Used only when `service_token()` is absent.
///
/// The schema snapshot grants `authenticated` SELECT-only on `credit_ledger`.
/// Live databases with those grants reject this insert. A rejected or empty
/// insert is a hard failure: do not reserve, capture, refund, or grant credits
/// as if the row had been written.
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
    let _ = supabase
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
        .await;
    if ledger_has_key(supabase, token, idempotency_key).await? {
        current_balance(supabase, token, workspace_id).await
    } else {
        Err(local_ledger_write_rejected())
    }
}

fn local_ledger_write_rejected() -> AppError {
    AppError::Forbidden(
        "Écriture credit_ledger refusée. Sans SUPABASE_SECRET_KEY, le jeton utilisateur ne peut pas insérer : authenticated est SELECT-only sur credit_ledger.".into(),
    )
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn refund_uses_ledger_when_reserved_credits_is_stale_zero() {
        assert_eq!(
            resolve_refund_amount(Some(0.0), Some(24.0), true),
            Some(24.0)
        );
        assert_eq!(resolve_refund_amount(Some(0.0), None, true), Some(24.0));
        assert_eq!(resolve_refund_amount(None, Some(24.0), true), Some(24.0));
    }

    #[test]
    fn refund_skips_when_nothing_was_reserved() {
        assert_eq!(resolve_refund_amount(Some(0.0), None, false), None);
        assert_eq!(resolve_refund_amount(None, None, false), None);
        assert_eq!(resolve_refund_amount(Some(24.0), None, false), None);
    }

    #[test]
    fn refund_keeps_positive_generation_amount_without_ledger_read() {
        assert_eq!(resolve_refund_amount(Some(24.0), None, true), Some(24.0));
        assert_eq!(
            resolve_refund_amount(Some(12.0), Some(24.0), true),
            Some(24.0)
        );
    }

    #[test]
    fn capture_reserved_falls_back_from_stale_zero() {
        assert_eq!(resolve_capture_reserved(0.0, Some(24.0)), 24.0);
        assert_eq!(resolve_capture_reserved(0.0, None), 24.0);
        assert_eq!(resolve_capture_reserved(24.0, None), 24.0);
        assert_eq!(resolve_capture_reserved(12.0, Some(24.0)), 24.0);
    }

    #[test]
    fn completed_or_captured_generation_is_not_refundable() {
        assert!(refund_blocked(Some("completed"), false));
        assert!(refund_blocked(Some("failed"), true));
        assert!(!refund_blocked(Some("failed"), false));
        assert!(!refund_blocked(Some("cancelled"), false));
        assert!(!refund_blocked(Some("queued"), false));
    }

    #[test]
    fn cancelled_failed_or_refunded_generation_is_not_capturable() {
        assert!(capture_blocked(Some("cancelled"), false));
        assert!(capture_blocked(Some("failed"), false));
        assert!(capture_blocked(Some("completed"), true));
        assert!(!capture_blocked(Some("completed"), false));
        assert!(!capture_blocked(Some("assembling"), false));
    }

    #[test]
    fn settle_delta_is_retry_stable() {
        assert_eq!(settle_delta(24.0, 24.0), 0.0);
        assert_eq!(settle_delta(24.0, 20.0), 4.0);
        assert_eq!(settle_delta(24.0, 30.0), -6.0);
    }

    #[test]
    fn missing_generation_credit_rpc_keeps_append_fallback() {
        assert!(generation_credit_rpc_missing(&AppError::NotFound(
            "Not found.".into()
        )));
        assert!(generation_credit_rpc_missing(&AppError::BadRequest(
            "Could not find the function public.capture_generation_credits".into()
        )));
        assert!(generation_credit_rpc_missing(&AppError::BadRequest(
            "PGRST202".into()
        )));
        assert!(!generation_credit_rpc_missing(&AppError::BadRequest(
            "Supabase request failed.".into()
        )));
        assert!(!generation_credit_rpc_missing(&AppError::Conflict(
            "Crédits insuffisants.".into()
        )));
    }
}
