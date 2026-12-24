//! Editor API surface: uploads, JSON documents, export jobs, and the in-process
//! poller. Storage uses the Supabase `editor` bucket when the service key is
//! present; otherwise disk fallback under `STORAGE_DIR/editor-state`.

mod disk_fallback;
mod documents;
mod export;
mod hub;
mod jobs;
mod upload;
mod validate;

pub use documents::{load_document, save_document};
pub use export::{
    cancel_export, export_file, export_status, export_url, retry_export, start_export,
};
pub use hub::{spawn_editor_poller, EditorHub};
pub use upload::{upload_file, upload_media, upload_url};
