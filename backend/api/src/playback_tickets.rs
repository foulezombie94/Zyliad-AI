use std::collections::HashMap;
use std::path::{Component, Path};
use std::sync::Arc;
use std::time::{Duration, Instant};

use tokio::sync::Mutex;
use uuid::Uuid;

const PREVIEW_WINDOW: Duration = Duration::from_secs(60);
const PREVIEW_MAX: usize = 8;
const PORTRAIT_WINDOW: Duration = Duration::from_secs(60);
const PORTRAIT_MAX: usize = 8;
const MEDIA_JOB_WINDOW: Duration = Duration::from_secs(60);
const MEDIA_JOB_MAX: usize = 8;
const EDIT_WINDOW: Duration = Duration::from_secs(60);
const EDIT_MAX: usize = 8;
const EDIT_IN_FLIGHT_MAX: usize = 2;
const SSE_TICKET_TTL: Duration = Duration::from_secs(60);

fn sse_ticket_well_formed(ticket: &str) -> bool {
    Uuid::parse_str(ticket).is_ok()
}

#[derive(Clone)]
pub struct TicketHub {
    inner: Arc<Mutex<HashMap<String, Ticket>>>,
    sse: Arc<Mutex<HashMap<String, SseTicket>>>,
    editor: Arc<Mutex<HashMap<String, EditorTicket>>>,
    preview: Arc<Mutex<HashMap<Uuid, Vec<Instant>>>>,
    portrait: Arc<Mutex<HashMap<Uuid, Vec<Instant>>>>,
    media_job: Arc<Mutex<HashMap<Uuid, Vec<Instant>>>>,
    edit: Arc<Mutex<HashMap<Uuid, Vec<Instant>>>>,
    edit_inflight: Arc<Mutex<HashMap<Uuid, usize>>>,
}

#[derive(Clone)]
pub struct Ticket {
    pub asset_id: Uuid,
    pub user_id: Uuid,
    pub workspace_id: Uuid,
    pub storage_key: String,
    pub mime: String,
    expires: Instant,
}

#[derive(Clone)]
pub struct SseTicket {
    pub generation_id: Uuid,
    pub user_id: Uuid,
    pub workspace_id: Uuid,
    pub access_token: String,
    expires: Instant,
}

#[derive(Clone)]
pub struct EditorTicket {
    pub upload_id: Uuid,
    pub user_id: Uuid,
    pub workspace_id: Uuid,
    pub access_token: String,
    expires: Instant,
}

impl Default for TicketHub {
    fn default() -> Self {
        Self::new()
    }
}

/// Relative storage keys only: no absolute paths, prefixes, or parent segments.
pub fn storage_key_is_safe(key: &str) -> bool {
    if key.is_empty() || key.len() > 512 || key.contains('\0') || key.contains("..") {
        return false;
    }
    if key.contains('\\') || key.contains(':') {
        return false;
    }
    let path = Path::new(key);
    if path.is_absolute() {
        return false;
    }
    let mut saw_normal = false;
    for component in path.components() {
        match component {
            Component::Normal(_) => saw_normal = true,
            Component::CurDir
            | Component::ParentDir
            | Component::RootDir
            | Component::Prefix(_) => return false,
        }
    }
    saw_normal
}

impl TicketHub {
    pub fn new() -> Self {
        Self {
            inner: Arc::new(Mutex::new(HashMap::new())),
            sse: Arc::new(Mutex::new(HashMap::new())),
            editor: Arc::new(Mutex::new(HashMap::new())),
            preview: Arc::new(Mutex::new(HashMap::new())),
            portrait: Arc::new(Mutex::new(HashMap::new())),
            media_job: Arc::new(Mutex::new(HashMap::new())),
            edit: Arc::new(Mutex::new(HashMap::new())),
            edit_inflight: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub async fn allow_preview(&self, user_id: Uuid) -> bool {
        allow_in_window(&self.preview, user_id, PREVIEW_WINDOW, PREVIEW_MAX).await
    }

    pub async fn allow_portrait(&self, user_id: Uuid) -> bool {
        allow_in_window(&self.portrait, user_id, PORTRAIT_WINDOW, PORTRAIT_MAX).await
    }

    pub async fn allow_media_job(&self, user_id: Uuid) -> bool {
        allow_in_window(&self.media_job, user_id, MEDIA_JOB_WINDOW, MEDIA_JOB_MAX).await
    }

    pub async fn allow_edit(&self, user_id: Uuid) -> bool {
        allow_in_window(&self.edit, user_id, EDIT_WINDOW, EDIT_MAX).await
    }

    pub async fn try_begin_edit(&self, user_id: Uuid) -> bool {
        if user_id.is_nil() {
            return false;
        }
        let mut guard = self.edit_inflight.lock().await;
        let count = guard.entry(user_id).or_insert(0);
        if *count >= EDIT_IN_FLIGHT_MAX {
            return false;
        }
        *count += 1;
        true
    }

    pub async fn end_edit(&self, user_id: Uuid) {
        let mut guard = self.edit_inflight.lock().await;
        if let Some(count) = guard.get_mut(&user_id) {
            *count = count.saturating_sub(1);
            if *count == 0 {
                guard.remove(&user_id);
            }
        }
    }

    pub async fn issue(
        &self,
        asset_id: Uuid,
        user_id: Uuid,
        workspace_id: Uuid,
        storage_key: String,
        mime: String,
    ) -> String {
        self.cleanup().await;
        if !storage_key_is_safe(&storage_key) {
            return String::new();
        }
        let ticket = Uuid::new_v4().to_string();
        self.inner.lock().await.insert(
            ticket.clone(),
            Ticket {
                asset_id,
                user_id,
                workspace_id,
                storage_key,
                mime,
                expires: Instant::now() + Duration::from_secs(180),
            },
        );
        ticket
    }

    pub async fn redeem(&self, ticket: &str, asset_id: Uuid) -> Option<Ticket> {
        self.cleanup().await;
        let guard = self.inner.lock().await;
        let entry = guard.get(ticket)?;
        if entry.asset_id != asset_id
            || entry.expires <= Instant::now()
            || entry.user_id.is_nil()
            || entry.workspace_id.is_nil()
            || entry.storage_key.is_empty()
            || !storage_key_is_safe(&entry.storage_key)
        {
            return None;
        }
        Some(entry.clone())
    }

    pub async fn issue_sse(
        &self,
        generation_id: Uuid,
        user_id: Uuid,
        workspace_id: Uuid,
        access_token: String,
    ) -> String {
        self.cleanup().await;
        if generation_id.is_nil()
            || user_id.is_nil()
            || workspace_id.is_nil()
            || access_token.is_empty()
        {
            return String::new();
        }
        let ticket = Uuid::new_v4().to_string();
        self.sse.lock().await.insert(
            ticket.clone(),
            SseTicket {
                generation_id,
                user_id,
                workspace_id,
                access_token,
                expires: Instant::now() + SSE_TICKET_TTL,
            },
        );
        ticket
    }

    /// Single-use capability: bound to `generation_id`, expires after 60s, and
    /// removed on redeem so EventSource reconnect cannot replay the same URL.
    /// Reconnects must request a new `/events-ticket`; the JWT stays server-side.
    pub async fn redeem_sse(&self, ticket: &str, generation_id: Uuid) -> Option<SseTicket> {
        self.cleanup().await;
        if !sse_ticket_well_formed(ticket) || generation_id.is_nil() {
            return None;
        }
        let mut guard = self.sse.lock().await;
        let entry = guard.get(ticket)?;
        if entry.generation_id != generation_id
            || entry.expires <= Instant::now()
            || entry.user_id.is_nil()
            || entry.workspace_id.is_nil()
            || entry.access_token.is_empty()
        {
            return None;
        }
        guard.remove(ticket)
    }

    pub async fn issue_editor(
        &self,
        upload_id: Uuid,
        user_id: Uuid,
        workspace_id: Uuid,
        access_token: String,
    ) -> String {
        self.cleanup().await;
        let ticket = Uuid::new_v4().to_string();
        self.editor.lock().await.insert(
            ticket.clone(),
            EditorTicket {
                upload_id,
                user_id,
                workspace_id,
                access_token,
                expires: Instant::now() + Duration::from_secs(180),
            },
        );
        ticket
    }

    pub async fn redeem_editor(&self, ticket: &str, upload_id: Uuid) -> Option<EditorTicket> {
        self.cleanup().await;
        let guard = self.editor.lock().await;
        let entry = guard.get(ticket)?;
        if entry.upload_id != upload_id
            || entry.expires <= Instant::now()
            || entry.user_id.is_nil()
            || entry.workspace_id.is_nil()
            || entry.access_token.is_empty()
        {
            return None;
        }
        Some(entry.clone())
    }

    async fn cleanup(&self) {
        let now = Instant::now();
        self.inner
            .lock()
            .await
            .retain(|_, ticket| ticket.expires > now);
        self.sse
            .lock()
            .await
            .retain(|_, ticket| ticket.expires > now);
        self.editor
            .lock()
            .await
            .retain(|_, ticket| ticket.expires > now);
        prune_window(&self.preview, PREVIEW_WINDOW).await;
        prune_window(&self.portrait, PORTRAIT_WINDOW).await;
        prune_window(&self.media_job, MEDIA_JOB_WINDOW).await;
        prune_window(&self.edit, EDIT_WINDOW).await;
    }
}

async fn allow_in_window(
    map: &Mutex<HashMap<Uuid, Vec<Instant>>>,
    user_id: Uuid,
    window: Duration,
    max: usize,
) -> bool {
    if user_id.is_nil() {
        return false;
    }
    let now = Instant::now();
    let mut guard = map.lock().await;
    guard.retain(|_, stamps| {
        stamps.retain(|stamp| now.duration_since(*stamp) < window);
        !stamps.is_empty()
    });
    let stamps = guard.entry(user_id).or_default();
    if stamps.len() >= max {
        return false;
    }
    stamps.push(now);
    true
}

async fn prune_window(map: &Mutex<HashMap<Uuid, Vec<Instant>>>, window: Duration) {
    let now = Instant::now();
    map.lock().await.retain(|_, stamps| {
        stamps.retain(|stamp| now.duration_since(*stamp) < window);
        !stamps.is_empty()
    });
}

#[cfg(test)]
mod tests {
    use super::TicketHub;
    use std::time::{Duration, Instant};
    use uuid::Uuid;

    #[tokio::test]
    async fn sse_ticket_is_bound_to_generation_and_rejects_reuse() {
        let hub = TicketHub::new();
        let generation = Uuid::new_v4();
        let other = Uuid::new_v4();
        let user = Uuid::new_v4();
        let workspace = Uuid::new_v4();
        let ticket = hub
            .issue_sse(generation, user, workspace, "user-jwt".into())
            .await;
        assert!(!ticket.is_empty());
        assert!(hub.redeem_sse(&ticket, other).await.is_none());
        let redeemed = hub.redeem_sse(&ticket, generation).await.expect("redeem");
        assert_eq!(redeemed.generation_id, generation);
        assert_eq!(redeemed.user_id, user);
        assert_eq!(redeemed.workspace_id, workspace);
        assert!(hub.redeem_sse(&ticket, generation).await.is_none());
    }

    #[tokio::test]
    async fn sse_reconnect_requires_a_fresh_ticket_for_the_same_generation() {
        let hub = TicketHub::new();
        let generation = Uuid::new_v4();
        let user = Uuid::new_v4();
        let workspace = Uuid::new_v4();
        let first = hub
            .issue_sse(generation, user, workspace, "user-jwt".into())
            .await;
        assert!(hub.redeem_sse(&first, generation).await.is_some());
        assert!(hub.redeem_sse(&first, generation).await.is_none());
        let second = hub
            .issue_sse(generation, user, workspace, "user-jwt".into())
            .await;
        assert_ne!(first, second);
        let redeemed = hub
            .redeem_sse(&second, generation)
            .await
            .expect("fresh ticket");
        assert_eq!(redeemed.generation_id, generation);
        assert_eq!(redeemed.access_token, "user-jwt");
        assert!(hub.redeem_sse(&second, generation).await.is_none());
    }

    #[tokio::test]
    async fn sse_ticket_expires_and_rejects_malformed_values() {
        let hub = TicketHub::new();
        let generation = Uuid::new_v4();
        let ticket = hub
            .issue_sse(
                generation,
                Uuid::new_v4(),
                Uuid::new_v4(),
                "user-jwt".into(),
            )
            .await;
        {
            let mut guard = hub.sse.lock().await;
            let entry = guard.get_mut(&ticket).expect("ticket");
            entry.expires = Instant::now() - Duration::from_secs(1);
        }
        assert!(hub.redeem_sse(&ticket, generation).await.is_none());
        assert!(hub.redeem_sse("not-a-ticket", generation).await.is_none());
        assert!(hub.redeem_sse("", generation).await.is_none());
    }

    #[tokio::test]
    async fn playback_ticket_stays_reusable_for_range_requests() {
        let hub = TicketHub::new();
        let asset = Uuid::new_v4();
        let ticket = hub
            .issue(
                asset,
                Uuid::new_v4(),
                Uuid::new_v4(),
                "workspace/asset.mp4".into(),
                "video/mp4".into(),
            )
            .await;
        assert!(hub.redeem(&ticket, asset).await.is_some());
        assert!(hub.redeem(&ticket, asset).await.is_some());
    }
}
