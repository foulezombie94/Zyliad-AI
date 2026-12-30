use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthUser {
    pub id: Uuid,
    pub email: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Profile {
    pub id: Uuid,
    pub display_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Workspace {
    pub id: Uuid,
    pub name: String,
    pub owner_id: Uuid,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Project {
    pub id: Uuid,
    pub workspace_id: Uuid,
    pub created_by: Uuid,
    pub title: String,
    pub prompt: String,
    pub format: String,
    pub duration_seconds: i32,
    pub status: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Generation {
    pub id: Uuid,
    pub project_id: Uuid,
    pub workspace_id: Uuid,
    pub created_by: Uuid,
    pub status: String,
    pub current_step: Option<String>,
    pub progress_completed: i32,
    pub progress_total: i32,
    pub error_message: Option<String>,
    pub prompt: String,
    pub story: Option<Value>,
    pub storyboard: Option<Value>,
    pub production_plan: Option<Value>,
    pub estimated_credits: Option<f64>,
    pub reserved_credits: Option<f64>,
    pub actual_credits: Option<f64>,
    pub output_asset_id: Option<Uuid>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Asset {
    pub id: Uuid,
    pub workspace_id: Uuid,
    pub project_id: Option<Uuid>,
    pub generation_id: Option<Uuid>,
    pub shot_id: Option<String>,
    pub kind: String,
    pub role: String,
    pub storage_provider: String,
    pub storage_key: String,
    pub mime_type: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreditEntry {
    pub id: Uuid,
    pub workspace_id: Uuid,
    pub generation_id: Option<Uuid>,
    pub entry_type: String,
    pub amount: f64,
    pub balance_after: f64,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Job {
    pub id: Uuid,
    pub generation_id: Option<Uuid>,
    pub workspace_id: Option<Uuid>,
    pub kind: String,
    pub status: String,
    pub payload: Value,
    pub attempts: i32,
    pub locked_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Character {
    pub id: Uuid,
    pub workspace_id: Uuid,
    pub project_id: Option<Uuid>,
    pub generation_id: Option<Uuid>,
    pub name: String,
    pub identity: Value,
    pub appearance: Value,
    pub voice: Value,
    #[serde(default)]
    pub reference_asset_id: Option<Uuid>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Notification {
    pub id: Uuid,
    pub user_id: Uuid,
    pub workspace_id: Option<Uuid>,
    pub kind: String,
    pub title: String,
    pub body: Option<String>,
    pub data: Value,
    pub read_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProviderJob {
    pub id: Uuid,
    pub generation_id: Uuid,
    pub workspace_id: Uuid,
    pub shot_id: Option<String>,
    pub provider: String,
    pub category: String,
    pub external_job_id: Option<String>,
    pub status: String,
    pub attempt: i32,
    pub error_message: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct CreateProjectRequest {
    pub title: Option<String>,
    pub prompt: String,
    pub format: Option<String>,
    pub duration_seconds: Option<i32>,
    pub theme: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct PatchProjectRequest {
    pub title: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct StoryPreviewRequest {
    pub prompt: String,
    pub format: Option<String>,
    pub duration_seconds: Option<i32>,
    pub theme: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateCharacterRequest {
    pub name: String,
    pub appearance: Option<String>,
    pub personality: Option<String>,
    pub wardrobe: Option<String>,
    pub voice: Option<String>,
    pub role: Option<String>,
    pub theme: Option<String>,
    pub source: Option<String>,
    pub image_base64: Option<String>,
    pub image_mime: Option<String>,
    pub image_model: Option<String>,
    pub generate_portrait: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub struct PatchCharacterRequest {
    pub name: Option<String>,
    pub appearance: Option<String>,
    pub personality: Option<String>,
    pub wardrobe: Option<String>,
    pub voice: Option<String>,
    pub role: Option<String>,
    pub theme: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct PatchShotRequest {
    pub dialogue: Option<String>,
    pub action: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Series {
    pub id: Uuid,
    pub workspace_id: Uuid,
    pub created_by: Uuid,
    pub title: String,
    pub logline: String,
    pub theme: String,
    pub custom_style: Option<String>,
    pub format: String,
    pub status: String,
    #[serde(default = "default_image_model")]
    pub image_model: String,
    #[serde(default = "default_video_model")]
    pub video_model: String,
    #[serde(default = "default_true")]
    pub subtitles: bool,
    #[serde(default = "default_true")]
    pub music: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

fn default_image_model() -> String {
    "nano-banana".into()
}

fn default_video_model() -> String {
    "veo-31-fast".into()
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SeriesCharacterLink {
    pub series_id: Uuid,
    pub character_id: Uuid,
    pub workspace_id: Uuid,
    pub role: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Episode {
    pub id: Uuid,
    pub series_id: Uuid,
    pub workspace_id: Uuid,
    pub created_by: Uuid,
    pub number: i32,
    pub title: String,
    pub prompt: String,
    pub script: String,
    pub summary: String,
    pub status: String,
    pub project_id: Option<Uuid>,
    pub generation_id: Option<Uuid>,
    pub story: Option<Value>,
    pub storyboard: Option<Value>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EpisodeScene {
    pub id: Uuid,
    pub episode_id: Uuid,
    pub workspace_id: Uuid,
    pub scene_number: i32,
    pub title: String,
    pub setting: String,
    pub action: String,
    pub dialogue: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SeriesMemory {
    pub series_id: Uuid,
    pub workspace_id: Uuid,
    pub summary: String,
    pub events: Value,
    pub relationships: Value,
    pub locations: Value,
    pub unresolved: Value,
    pub character_arcs: Value,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct CreateSeriesRequest {
    pub title: String,
    pub logline: Option<String>,
    pub theme: Option<String>,
    pub custom_style: Option<String>,
    pub format: Option<String>,
    pub image_model: Option<String>,
    pub video_model: Option<String>,
    pub subtitles: Option<bool>,
    pub music: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub struct PatchSeriesRequest {
    pub title: Option<String>,
    pub logline: Option<String>,
    pub format: Option<String>,
    pub status: Option<String>,
    pub custom_style: Option<String>,
    pub image_model: Option<String>,
    pub video_model: Option<String>,
    pub subtitles: Option<bool>,
    pub music: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub struct AttachSeriesCharacterRequest {
    pub character_id: Option<Uuid>,
    pub name: Option<String>,
    pub appearance: Option<String>,
    pub personality: Option<String>,
    pub wardrobe: Option<String>,
    pub voice: Option<String>,
    pub role: Option<String>,
    pub theme: Option<String>,
    pub source: Option<String>,
    pub image_base64: Option<String>,
    pub image_mime: Option<String>,
    pub image_model: Option<String>,
    pub generate_portrait: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub struct CreateEpisodeRequest {
    pub title: Option<String>,
    pub prompt: String,
}

#[derive(Debug, Deserialize)]
pub struct PatchEpisodeRequest {
    pub title: Option<String>,
    pub prompt: Option<String>,
    pub script: Option<String>,
    pub summary: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct PatchSeriesMemoryRequest {
    pub summary: Option<String>,
    pub events: Option<Value>,
    pub relationships: Option<Value>,
    pub locations: Option<Value>,
    pub unresolved: Option<Value>,
    pub character_arcs: Option<Value>,
}

#[derive(Debug, Serialize)]
pub struct MeResponse {
    pub user_id: Uuid,
    pub email: Option<String>,
    pub display_name: Option<String>,
    pub workspace_id: Uuid,
    pub credits: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProgressEvent {
    pub event: String,
    pub generation_id: Uuid,
    pub status: String,
    pub progress: ProgressCount,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProgressCount {
    pub completed: i32,
    pub total: i32,
}
