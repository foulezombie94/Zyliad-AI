use std::sync::Arc;

use zyliad_core::config::Config;
use zyliad_core::supabase::Supabase;

use crate::editor::EditorHub;
use crate::playback_tickets::TicketHub;

#[derive(Clone)]
pub struct AppState {
    pub config: Config,
    pub supabase: Supabase,
    pub editor: Arc<EditorHub>,
    pub tickets: TicketHub,
}
