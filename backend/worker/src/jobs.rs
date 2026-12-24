use chrono::{DateTime, Duration, Utc};
use serde_json::Value;

/// Job kinds the worker is allowed to claim and run.
pub const KNOWN_JOB_KINDS: [&str; 3] =
    ["generation.run", "generation.reassemble", "shot.regenerate"];

/// Job workspace must be present and equal the generation workspace loaded with the service token.
pub fn generation_belongs_to_job<T: PartialEq>(
    generation_workspace_id: T,
    job_workspace_id: Option<T>,
) -> bool {
    job_workspace_id.as_ref() == Some(&generation_workspace_id)
}

/// Accept `shot_id` only when it is a non-empty id present on the generation storyboard.
pub fn storyboard_contains_shot(storyboard: Option<&Value>, shot_id: &str) -> bool {
    if shot_id.is_empty() {
        return false;
    }
    storyboard
        .and_then(|board| board.get("shots"))
        .and_then(Value::as_array)
        .map(|shots| {
            shots
                .iter()
                .any(|shot| shot.get("id").and_then(Value::as_str) == Some(shot_id))
        })
        .unwrap_or(false)
}

pub fn is_known_job_kind(kind: &str) -> bool {
    KNOWN_JOB_KINDS.contains(&kind)
}

/// A queued job may be claimed only when kind, generation, and workspace are present.
pub fn job_claim_ids_present<T>(
    kind: &str,
    generation_id: Option<T>,
    workspace_id: Option<T>,
) -> bool {
    is_known_job_kind(kind) && generation_id.is_some() && workspace_id.is_some()
}

pub fn shot_id_from_payload(payload: &Value) -> &str {
    payload.get("shot_id").and_then(Value::as_str).unwrap_or("")
}

/// Provider job workspace must equal the generation workspace before any privileged mutation.
pub fn provider_job_belongs_to_generation<T: PartialEq>(
    generation_workspace_id: T,
    provider_workspace_id: T,
) -> bool {
    generation_workspace_id == provider_workspace_id
}

/// Stuck-generation failure is allowed only when the generation still belongs to a live workspace
/// and its creator remains a member of that workspace.
pub fn generation_workspace_relation_ok(workspace_exists: bool, creator_is_member: bool) -> bool {
    workspace_exists && creator_is_member
}

/// Worker marks a `jobs` row stale after this many minutes without a fresh lock.
pub const STALE_LOCK_MINUTES: i64 = 15;
/// Reconciler fails in-flight generations older than this.
pub const STUCK_GENERATION_MINUTES: i64 = 20;
/// Matches `jobs.max_attempts` default and the worker retry check.
pub const MAX_JOB_ATTEMPTS: i32 = 2;
/// Editor export claim SQL requeues locks older than this.
#[cfg(test)]
pub const EDITOR_STALE_LOCK_MINUTES: i64 = 12;

pub fn lock_is_fresh(locked_at: Option<DateTime<Utc>>, now: DateTime<Utc>) -> bool {
    locked_at
        .map(|locked| locked > now - Duration::minutes(STALE_LOCK_MINUTES))
        .unwrap_or(false)
}

/// `attempts` is the value stored before the worker increments it on claim.
pub fn status_after_run_failure(attempts_before_claim: i32) -> &'static str {
    if attempts_before_claim + 1 < MAX_JOB_ATTEMPTS {
        "queued"
    } else {
        "failed"
    }
}

pub fn status_after_stale_lock(attempts: i32) -> &'static str {
    if attempts >= MAX_JOB_ATTEMPTS {
        "failed"
    } else {
        "queued"
    }
}

pub fn generation_is_stuck(created_at: DateTime<Utc>, now: DateTime<Utc>) -> bool {
    created_at < now - Duration::minutes(STUCK_GENERATION_MINUTES)
}

/// PostgREST maps a missing RPC to NotFound. Live databases without `claim_queued_job`
/// must keep processing through the REST fallback.
pub fn claim_rpc_unavailable(message: &str) -> bool {
    let lower = message.to_ascii_lowercase();
    lower.contains("not found")
        || lower.contains("could not find the function")
        || lower.contains("pgrst202")
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;
    use serde_json::json;

    #[derive(Clone, Copy, Debug, PartialEq, Eq)]
    struct WorkspaceId(u8);

    fn ts(minutes: i64) -> DateTime<Utc> {
        Utc.with_ymd_and_hms(2026, 12, 24, 12, 0, 0).unwrap() + Duration::minutes(minutes)
    }

    #[test]
    fn stale_lock_constants_match_worker_policy() {
        assert_eq!(STALE_LOCK_MINUTES, 15);
        assert_eq!(STUCK_GENERATION_MINUTES, 20);
        assert_eq!(MAX_JOB_ATTEMPTS, 2);
        assert_eq!(EDITOR_STALE_LOCK_MINUTES, 12);
    }

    #[test]
    fn fresh_lock_is_kept() {
        let now = ts(0);
        assert!(lock_is_fresh(Some(ts(-14)), now));
        assert!(!lock_is_fresh(Some(ts(-15)), now));
        assert!(!lock_is_fresh(Some(ts(-16)), now));
        assert!(!lock_is_fresh(None, now));
    }

    #[test]
    fn first_failure_requeues_second_fails() {
        assert_eq!(status_after_run_failure(0), "queued");
        assert_eq!(status_after_run_failure(1), "failed");
        assert_eq!(status_after_stale_lock(1), "queued");
        assert_eq!(status_after_stale_lock(2), "failed");
    }

    #[test]
    fn stuck_generation_uses_twenty_minute_cutoff() {
        let now = ts(0);
        assert!(!generation_is_stuck(ts(-19), now));
        assert!(generation_is_stuck(ts(-21), now));
    }

    #[test]
    fn generation_must_match_job_workspace() {
        let workspace = WorkspaceId(1);
        let other = WorkspaceId(2);
        assert!(generation_belongs_to_job(workspace, Some(workspace)));
        assert!(!generation_belongs_to_job(workspace, Some(other)));
        assert!(!generation_belongs_to_job(workspace, None));
    }

    #[test]
    fn shot_id_must_exist_on_storyboard() {
        let board = json!({
            "shots": [
                { "id": "shot_01" },
                { "id": "shot_02" }
            ]
        });
        assert!(storyboard_contains_shot(Some(&board), "shot_01"));
        assert!(!storyboard_contains_shot(Some(&board), "shot_99"));
        assert!(!storyboard_contains_shot(Some(&board), ""));
        assert!(!storyboard_contains_shot(None, "shot_01"));
        assert!(!storyboard_contains_shot(Some(&json!({})), "shot_01"));
    }

    #[test]
    fn unknown_kind_or_missing_ids_cannot_be_claimed() {
        assert!(is_known_job_kind("generation.run"));
        assert!(is_known_job_kind("generation.reassemble"));
        assert!(is_known_job_kind("shot.regenerate"));
        assert!(!is_known_job_kind("generation.explode"));
        assert!(!is_known_job_kind(""));
        assert!(job_claim_ids_present(
            "generation.run",
            Some(WorkspaceId(1)),
            Some(WorkspaceId(1))
        ));
        assert!(!job_claim_ids_present(
            "generation.run",
            None,
            Some(WorkspaceId(1))
        ));
        assert!(!job_claim_ids_present(
            "generation.run",
            Some(WorkspaceId(1)),
            None
        ));
        assert!(!job_claim_ids_present(
            "unknown.kind",
            Some(WorkspaceId(1)),
            Some(WorkspaceId(1))
        ));
    }

    #[test]
    fn shot_id_is_read_from_payload() {
        assert_eq!(
            shot_id_from_payload(&json!({ "shot_id": "shot_01" })),
            "shot_01"
        );
        assert_eq!(shot_id_from_payload(&json!({})), "");
    }

    #[test]
    fn provider_job_must_match_generation_workspace() {
        let workspace = WorkspaceId(1);
        assert!(provider_job_belongs_to_generation(workspace, workspace));
        assert!(!provider_job_belongs_to_generation(
            workspace,
            WorkspaceId(2)
        ));
    }

    #[test]
    fn stuck_generation_requires_workspace_membership() {
        assert!(generation_workspace_relation_ok(true, true));
        assert!(!generation_workspace_relation_ok(true, false));
        assert!(!generation_workspace_relation_ok(false, true));
        assert!(!generation_workspace_relation_ok(false, false));
    }

    #[test]
    fn missing_claim_rpc_is_detected_from_mapped_errors() {
        assert!(claim_rpc_unavailable("Not found."));
        assert!(claim_rpc_unavailable(
            "Could not find the function public.claim_queued_job"
        ));
        assert!(!claim_rpc_unavailable("Supabase request failed."));
    }
}
