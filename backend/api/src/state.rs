use zyliad_core::config::Config;
use zyliad_core::supabase::Supabase;

#[derive(Clone)]
pub struct AppState {
    pub config: Config,
    pub supabase: Supabase,
}
