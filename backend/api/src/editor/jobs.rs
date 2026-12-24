use crate::editor::disk_fallback as editor_disk;
use crate::state::AppState;
use serde_json::json;
use std::sync::atomic::Ordering;
use std::sync::Arc;
use uuid::Uuid;
use zyliad_core::error::AppError;
use zyliad_core::supabase::{eq, select_all};
use zyliad_media::editor_runtime::{run_persisted_job, EditorJobRow};

const STALE_LOCK_MINUTES: i64 = 12;

pub(crate) async fn spawn_disk_job(state: Arc<AppState>, token: String, mut job: EditorJobRow) {
    {
        let mut running = state.editor.local_running.lock().await;
        running.insert(job.id, job.user_id);
    }
    tokio::spawn(async move {
        job.status = "running".into();
        job.attempts += 1;
        let _ = editor_disk::write_job(&state.config, &job).await;
        let cancel = state.editor.cancel_flag(job.id);
        let result = run_persisted_job(
            &state.config,
            &state.supabase,
            state.editor.runtime.as_ref(),
            &token,
            &job,
            cancel.clone(),
            Arc::new(|_, _| {}),
        )
        .await;
        match result {
            Ok((output_path, asset_id, duration, elapsed)) => {
                job.status = "completed".into();
                job.progress = 1.0;
                job.elapsed_ms = elapsed;
                job.output_path = Some(output_path);
                job.asset_id = asset_id;
                job.duration_seconds = Some(duration);
            }
            Err(err) => {
                let cancelled =
                    cancel.load(Ordering::Relaxed) || err.to_string().contains("annulé");
                job.status = if cancelled {
                    "cancelled".into()
                } else {
                    "failed".into()
                };
                job.error = if cancelled {
                    None
                } else {
                    Some(err.to_string())
                };
            }
        }
        let _ = editor_disk::write_job(&state.config, &job).await;
        state.editor.local_running.lock().await.remove(&job.id);
    });
}

pub(crate) async fn load_owned_job(
    state: &AppState,
    token: &str,
    user_id: Uuid,
    id: Uuid,
) -> Result<EditorJobRow, AppError> {
    match state
        .supabase
        .select::<EditorJobRow>(
            token,
            "editor_export_jobs",
            &format!("{}&{}", select_all(), eq("id", id)),
        )
        .await
    {
        Ok(rows) => {
            let job = rows
                .into_iter()
                .next()
                .ok_or_else(|| AppError::NotFound("Export introuvable.".into()))?;
            if job.user_id != user_id {
                return Err(AppError::Forbidden("Export inaccessible.".into()));
            }
            Ok(job)
        }
        Err(err) if editor_disk::missing_schema(&err.to_string()) => {
            let job = editor_disk::read_job(&state.config, id)
                .await
                .map_err(|_| AppError::NotFound("Export introuvable.".into()))?;
            if job.user_id != user_id {
                return Err(AppError::Forbidden("Export inaccessible.".into()));
            }
            Ok(job)
        }
        Err(err) => Err(err),
    }
}

fn lock_is_stale(locked_at: Option<&str>, fallback: Option<chrono::DateTime<chrono::Utc>>) -> bool {
    let cutoff = chrono::Utc::now() - chrono::Duration::minutes(STALE_LOCK_MINUTES);
    if let Some(raw) = locked_at {
        if let Ok(parsed) = chrono::DateTime::parse_from_rfc3339(raw) {
            return parsed.with_timezone(&chrono::Utc) < cutoff;
        }
    }
    fallback.map(|stamp| stamp < cutoff).unwrap_or(false)
}

async fn reclaim_disk_jobs_for_user(state: &AppState, user_id: Uuid) {
    let Ok(jobs) = editor_disk::list_jobs(&state.config).await else {
        return;
    };
    let running = state.editor.local_running.lock().await;
    for job in jobs {
        if job.user_id != user_id {
            continue;
        }
        if !matches!(job.status.as_str(), "running" | "cancel_requested") {
            continue;
        }
        if running.contains_key(&job.id) {
            continue;
        }
        let value = editor_disk::read_job_value(&state.config, job.id)
            .await
            .ok();
        let locked_at = value
            .as_ref()
            .and_then(|item| item.get("locked_at"))
            .and_then(|item| item.as_str());
        let mtime = tokio::fs::metadata(editor_disk::job_path(&state.config, job.id))
            .await
            .ok()
            .and_then(|meta| meta.modified().ok())
            .map(chrono::DateTime::<chrono::Utc>::from);
        if !lock_is_stale(locked_at, mtime) {
            continue;
        }
        let mut next = job;
        if next.status == "cancel_requested" {
            next.status = "cancelled".into();
            next.error = None;
        } else if next.attempts >= next.max_attempts {
            next.status = "failed".into();
            next.error = Some("Export interrompu (délai dépassé).".into());
        } else {
            next.status = "queued".into();
            next.error = None;
        }
        let _ = editor_disk::write_job(&state.config, &next).await;
    }
}

pub(crate) async fn reclaim_stale_jobs_for_user(state: &AppState, token: &str, user_id: Uuid) {
    if state.supabase.service_token().is_some() {
        return;
    }
    reclaim_disk_jobs_for_user(state, user_id).await;
    let cutoff = (chrono::Utc::now() - chrono::Duration::minutes(STALE_LOCK_MINUTES))
        .to_rfc3339_opts(chrono::SecondsFormat::Millis, true);
    let query = format!(
        "{}&{}&status=in.(running,cancel_requested)&locked_at=lt.{}",
        select_all(),
        eq("user_id", user_id),
        cutoff
    );
    let Ok(rows) = state
        .supabase
        .select::<serde_json::Value>(token, "editor_export_jobs", &query)
        .await
    else {
        return;
    };
    let running = state.editor.local_running.lock().await;
    for row in rows {
        let Some(id) = row
            .get("id")
            .and_then(|value| value.as_str())
            .and_then(|value| Uuid::parse_str(value).ok())
        else {
            continue;
        };
        if row.get("user_id").and_then(|value| value.as_str()) != Some(&user_id.to_string()) {
            continue;
        }
        if running.contains_key(&id) {
            continue;
        }
        let attempts = row
            .get("attempts")
            .and_then(|value| value.as_i64())
            .unwrap_or(0);
        let max_attempts = row
            .get("max_attempts")
            .and_then(|value| value.as_i64())
            .unwrap_or(2);
        let status = row
            .get("status")
            .and_then(|value| value.as_str())
            .unwrap_or("");
        let patch = if status == "cancel_requested" {
            json!({
                "status": "cancelled",
                "error": serde_json::Value::Null,
                "finished_at": chrono::Utc::now(),
                "updated_at": chrono::Utc::now(),
                "locked_at": serde_json::Value::Null,
                "locked_by": serde_json::Value::Null
            })
        } else if attempts >= max_attempts {
            json!({
                "status": "failed",
                "error": "Export interrompu (délai dépassé).",
                "finished_at": chrono::Utc::now(),
                "updated_at": chrono::Utc::now(),
                "locked_at": serde_json::Value::Null,
                "locked_by": serde_json::Value::Null
            })
        } else {
            json!({
                "status": "queued",
                "updated_at": chrono::Utc::now(),
                "locked_at": serde_json::Value::Null,
                "locked_by": serde_json::Value::Null
            })
        };
        let _ = state
            .supabase
            .update::<serde_json::Value>(token, "editor_export_jobs", &eq("id", id), patch)
            .await;
    }
}

pub(crate) async fn maybe_run_without_service(
    state: Arc<AppState>,
    token: String,
    user_id: Uuid,
    job_id: Uuid,
) {
    if state.supabase.service_token().is_some() {
        return;
    }
    reclaim_stale_jobs_for_user(&state, &token, user_id).await;
    {
        let mut running = state.editor.local_running.lock().await;
        if running.contains_key(&job_id) || running.values().any(|owner| *owner == user_id) {
            return;
        }
        running.insert(job_id, user_id);
    }
    tokio::spawn(async move {
        let claimed: Result<Vec<EditorJobRow>, _> = state
            .supabase
            .rpc(
                &token,
                "claim_own_editor_export_job",
                json!({ "job": job_id }),
            )
            .await;
        let Ok(rows) = claimed else {
            state.editor.local_running.lock().await.remove(&job_id);
            return;
        };
        let Some(job) = rows.into_iter().next() else {
            state.editor.local_running.lock().await.remove(&job_id);
            return;
        };
        let cancel = state.editor.cancel_flag(job_id);
        let result = run_persisted_job(
            &state.config,
            &state.supabase,
            state.editor.runtime.as_ref(),
            &token,
            &job,
            cancel.clone(),
            Arc::new(|_, _| {}),
        )
        .await;
        let patch = match result {
            Ok((output_path, asset_id, duration, elapsed)) => json!({
                "status": "completed",
                "progress": 1.0,
                "elapsed_ms": elapsed,
                "output_path": output_path,
                "asset_id": asset_id,
                "duration_seconds": duration,
                "finished_at": chrono::Utc::now(),
                "updated_at": chrono::Utc::now()
            }),
            Err(err) => {
                let cancelled =
                    cancel.load(Ordering::Relaxed) || err.to_string().contains("annulé");
                json!({
                    "status": if cancelled { "cancelled" } else { "failed" },
                    "error": if cancelled { serde_json::Value::Null } else { json!(err.to_string()) },
                    "finished_at": chrono::Utc::now(),
                    "updated_at": chrono::Utc::now()
                })
            }
        };
        let _ = state
            .supabase
            .update::<serde_json::Value>(&token, "editor_export_jobs", &eq("id", job_id), patch)
            .await;
        state.editor.local_running.lock().await.remove(&job_id);
    });
}

#[cfg(test)]
mod tests {
    use super::{lock_is_stale, STALE_LOCK_MINUTES};

    #[test]
    fn editor_stale_lock_matches_claim_sql() {
        assert_eq!(STALE_LOCK_MINUTES, 12);
        let fresh = (chrono::Utc::now() - chrono::Duration::minutes(11)).to_rfc3339();
        let stale = (chrono::Utc::now() - chrono::Duration::minutes(13)).to_rfc3339();
        assert!(!lock_is_stale(Some(&fresh), None));
        assert!(lock_is_stale(Some(&stale), None));
        assert!(!lock_is_stale(None, None));
    }
}
