use crate::state::AppState;
use std::collections::HashMap;
use std::sync::atomic::AtomicBool;
use std::sync::Arc;
use tokio::sync::Mutex as AsyncMutex;
use uuid::Uuid;
use zyliad_media::editor_runtime::{process_available_jobs, EditorRuntime};

#[derive(Clone)]
pub struct EditorHub {
    pub(crate) runtime: Arc<EditorRuntime>,
    cancels: Arc<std::sync::Mutex<HashMap<Uuid, Arc<AtomicBool>>>>,
    pub(crate) local_running: Arc<AsyncMutex<HashMap<Uuid, Uuid>>>,
}

impl Default for EditorHub {
    fn default() -> Self {
        Self::new()
    }
}

impl EditorHub {
    pub fn new() -> Self {
        Self {
            runtime: Arc::new(EditorRuntime::new()),
            cancels: Arc::new(std::sync::Mutex::new(HashMap::new())),
            local_running: Arc::new(AsyncMutex::new(HashMap::new())),
        }
    }

    pub fn cancel_flag(&self, id: Uuid) -> Arc<AtomicBool> {
        let mut cancels = self.cancels.lock().unwrap_or_else(|err| err.into_inner());
        cancels
            .entry(id)
            .or_insert_with(|| Arc::new(AtomicBool::new(false)))
            .clone()
    }
}

pub fn spawn_editor_poller(state: Arc<AppState>) {
    tokio::spawn(async move {
        loop {
            let hub = state.editor.clone();
            let cancel_lookup = {
                let hub = hub.clone();
                Arc::new(move |id: Uuid| hub.cancel_flag(id))
            };
            let processed = process_available_jobs(
                &state.config,
                &state.supabase,
                hub.runtime.as_ref(),
                cancel_lookup,
                Arc::new(|_, _| {}),
            )
            .await;
            match processed {
                Ok(true) => continue,
                Ok(false) => tokio::time::sleep(std::time::Duration::from_millis(700)).await,
                Err(err) => {
                    tracing::warn!("editor poller: {err:?}");
                    tokio::time::sleep(std::time::Duration::from_secs(2)).await;
                }
            }
        }
    });
}
