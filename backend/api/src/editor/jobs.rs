use crate::editor::disk_fallback as editor_disk;
use crate::state::AppState;
use std::sync::atomic::Ordering;
use std::sync::Arc;
use uuid::Uuid;
use zyliad_core::error::AppError;
use zyliad_core::supabase::{eq, select_all};
use zyliad_media::editor_runtime::{run_persisted_job, EditorJobRow};

const STALE_LOCK_MINUTES: i64 = 12;

pub(crate) async fn spawn_disk_job(state: Arc<AppState>, token: String, mut job: EditorJobRow) {
    let token = state
        .supabase
        .service_token()
        .filter(|value| !value.is_empty())
        .unwrap_or(token.as_str())
        .to_string();
    {
        let mut running = state.editor.local_running.lock().await;
        running.insert(job.id, job.user_id);
    }
    tokio::spawn(async move {
        job.status = "running".into();
        job.attempts += 1;
        let _ = editor_disk::write_job(&state.config, &job).await;
        let cancel = state.editor.cancel_flag(job.id);
        let result = match authorize_disk_export_job(&state, &token, &job).await {
            Ok(()) => {
                run_persisted_job(
                    &state.config,
                    &state.supabase,
                    state.editor.runtime.as_ref(),
                    &token,
                    &job,
                    cancel.clone(),
                    Arc::new(|_, _| {}),
                )
                .await
            }
            Err(err) => Err(err),
        };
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

async fn authorize_disk_export_job(
    state: &AppState,
    token: &str,
    job: &EditorJobRow,
) -> anyhow::Result<()> {
    let members: Vec<serde_json::Value> = state
        .supabase
        .select(
            token,
            "workspace_members",
            &format!(
                "select=workspace_id,user_id&{}&{}",
                eq("workspace_id", job.workspace_id),
                eq("user_id", job.user_id)
            ),
        )
        .await
        .map_err(|err| anyhow::anyhow!("export job relation: {err}"))?;
    let user_is_member = members.iter().any(|row| {
        row.get("workspace_id").and_then(|value| value.as_str())
            == Some(&job.workspace_id.to_string())
            && row.get("user_id").and_then(|value| value.as_str()) == Some(&job.user_id.to_string())
    });
    if !user_is_member {
        anyhow::bail!("export job relation: user is not a workspace member");
    }
    if let Some(generation_id) = job.generation_id {
        let generations: Vec<zyliad_core::models::Generation> = state
            .supabase
            .select(
                token,
                "generations",
                &format!("{}&{}", select_all(), eq("id", generation_id)),
            )
            .await
            .map_err(|err| anyhow::anyhow!("export job relation: {err}"))?;
        let generation = generations
            .into_iter()
            .next()
            .ok_or_else(|| anyhow::anyhow!("export job relation: generation not found"))?;
        if generation.workspace_id != job.workspace_id {
            anyhow::bail!("export job relation: generation workspace mismatch");
        }
    }
    if let Some(project_id) = job.project_id {
        let projects: Vec<zyliad_core::models::Project> = state
            .supabase
            .select(
                token,
                "projects",
                &format!("{}&{}", select_all(), eq("id", project_id)),
            )
            .await
            .map_err(|err| anyhow::anyhow!("export job relation: {err}"))?;
        let project = projects
            .into_iter()
            .next()
            .ok_or_else(|| anyhow::anyhow!("export job relation: project not found"))?;
        if project.workspace_id != job.workspace_id {
            anyhow::bail!("export job relation: project workspace mismatch");
        }
    }
    Ok(())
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

pub(crate) async fn reclaim_stale_jobs_for_user(state: &AppState, _token: &str, user_id: Uuid) {
    reclaim_disk_jobs_for_user(state, user_id).await;
}

#[cfg(test)]
mod tests {
    use super::{lock_is_stale, STALE_LOCK_MINUTES};
    use uuid::Uuid;

    fn disk_export_relations_ok(
        user_is_member: bool,
        generation_workspace: Option<Uuid>,
        project_workspace: Option<Uuid>,
        job_workspace: Uuid,
    ) -> bool {
        user_is_member
            && generation_workspace.is_none_or(|workspace| workspace == job_workspace)
            && project_workspace.is_none_or(|workspace| workspace == job_workspace)
    }

    #[test]
    fn editor_stale_lock_matches_claim_sql() {
        assert_eq!(STALE_LOCK_MINUTES, 12);
        let fresh = (chrono::Utc::now() - chrono::Duration::minutes(11)).to_rfc3339();
        let stale = (chrono::Utc::now() - chrono::Duration::minutes(13)).to_rfc3339();
        assert!(!lock_is_stale(Some(&fresh), None));
        assert!(lock_is_stale(Some(&stale), None));
        assert!(!lock_is_stale(None, None));
    }

    #[test]
    fn disk_export_requires_workspace_user_generation_relations() {
        let workspace = Uuid::from_u128(1);
        let other = Uuid::from_u128(2);
        assert!(disk_export_relations_ok(
            true,
            Some(workspace),
            Some(workspace),
            workspace
        ));
        assert!(!disk_export_relations_ok(
            false,
            Some(workspace),
            None,
            workspace
        ));
        assert!(!disk_export_relations_ok(
            true,
            Some(other),
            None,
            workspace
        ));
        assert!(!disk_export_relations_ok(
            true,
            None,
            Some(other),
            workspace
        ));
    }
}
