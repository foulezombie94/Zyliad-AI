use std::collections::HashMap;
use std::path::{Component, Path};
use std::sync::Arc;
use std::time::{Duration, Instant};

use tokio::sync::Mutex;
use uuid::Uuid;

const PREVIEW_WINDOW: Duration = Duration::from_secs(60);
const PREVIEW_MAX: usize = 8;

#[derive(Clone)]
pub struct TicketHub {
    inner: Arc<Mutex<HashMap<String, Ticket>>>,
    sse: Arc<Mutex<HashMap<String, SseTicket>>>,
    editor: Arc<Mutex<HashMap<String, EditorTicket>>>,
    preview: Arc<Mutex<HashMap<Uuid, Vec<Instant>>>>,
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
        }
    }

    pub async fn allow_preview(&self, user_id: Uuid) -> bool {
        if user_id.is_nil() {
            return false;
        }
        let now = Instant::now();
        let mut guard = self.preview.lock().await;
        guard.retain(|_, stamps| {
            stamps.retain(|stamp| now.duration_since(*stamp) < PREVIEW_WINDOW);
            !stamps.is_empty()
        });
        let stamps = guard.entry(user_id).or_default();
        if stamps.len() >= PREVIEW_MAX {
            return false;
        }
        stamps.push(now);
        true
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
        let ticket = Uuid::new_v4().to_string();
        self.sse.lock().await.insert(
            ticket.clone(),
            SseTicket {
                generation_id,
                user_id,
                workspace_id,
                access_token,
                expires: Instant::now() + Duration::from_secs(60),
            },
        );
        ticket
    }

    pub async fn redeem_sse(&self, ticket: &str, generation_id: Uuid) -> Option<SseTicket> {
        self.cleanup().await;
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
        self.preview.lock().await.retain(|_, stamps| {
            stamps.retain(|stamp| now.duration_since(*stamp) < PREVIEW_WINDOW);
            !stamps.is_empty()
        });
    }
}
