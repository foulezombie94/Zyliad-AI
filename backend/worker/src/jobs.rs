use chrono::{DateTime, Duration, Utc};
use serde_json::Value;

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
}
