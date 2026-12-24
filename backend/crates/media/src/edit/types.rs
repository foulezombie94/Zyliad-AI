use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;
use std::sync::Arc;

#[derive(Debug, Clone)]
pub struct EditClip {
    pub video_path: PathBuf,
    pub voice_path: Option<PathBuf>,
    pub in_point: f64,
    pub out_point: f64,
    pub dialogue: String,
}

pub struct EditRender<'a> {
    pub ffmpeg: &'a str,
    pub clips: &'a [EditClip],
    pub output: &'a Path,
    pub voice_volume: f32,
    pub music_volume: f32,
    pub music_muted: bool,
    pub voice_muted: bool,
    pub music_path: Option<&'a Path>,
    pub subtitles: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TimelineExport {
    #[serde(default = "default_ratio")]
    pub ratio: String,
    #[serde(default = "default_resolution")]
    pub resolution: String,
    #[serde(default = "default_fps")]
    pub fps: u32,
    #[serde(default)]
    pub duration: f64,
    #[serde(default)]
    pub assets: Vec<ExportAsset>,
    #[serde(default)]
    pub tracks: Vec<ExportTrack>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportAsset {
    pub id: String,
    #[serde(default)]
    pub kind: String,
    #[serde(default)]
    pub asset_id: Option<String>,
    #[serde(default)]
    pub upload_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportTrack {
    #[serde(default)]
    pub kind: String,
    #[serde(default)]
    pub hidden: bool,
    #[serde(default)]
    pub muted: bool,
    #[serde(default)]
    pub clips: Vec<ExportClip>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportClip {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub asset_id: Option<String>,
    #[serde(default)]
    pub start: f64,
    #[serde(default)]
    pub in_point: f64,
    #[serde(default)]
    pub out_point: f64,
    #[serde(default = "default_speed")]
    pub speed: f64,
    #[serde(default = "default_volume")]
    pub volume: f64,
    #[serde(default = "default_opacity")]
    pub opacity: f64,
    #[serde(default)]
    pub fade_in: f64,
    #[serde(default)]
    pub fade_out: f64,
    #[serde(default = "default_scale")]
    pub scale: f64,
    #[serde(default)]
    pub brightness: f64,
    #[serde(default = "default_contrast")]
    pub contrast: f64,
    #[serde(default = "default_saturation")]
    pub saturation: f64,
    #[serde(default)]
    pub blur: f64,
    #[serde(default)]
    pub transition: String,
    #[serde(default = "default_transition")]
    pub transition_duration: f64,
    #[serde(default)]
    pub loop_audio: bool,
    #[serde(default)]
    pub text: Option<String>,
    #[serde(default)]
    pub style: Option<SubtitleStyle>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubtitleStyle {
    #[serde(default = "default_font")]
    pub font: String,
    #[serde(default = "default_font_size")]
    pub size: i32,
    #[serde(default = "default_color")]
    pub color: String,
    #[serde(default = "default_outline")]
    pub outline: String,
    #[serde(default)]
    pub background: Option<String>,
    #[serde(default = "default_position")]
    pub position: String,
}

#[derive(Clone)]
pub struct ResolvedAsset {
    pub id: String,
    pub kind: String,
    pub path: PathBuf,
}

pub struct TimelineRender<'a> {
    pub ffmpeg: &'a str,
    pub timeline: &'a TimelineExport,
    pub assets: &'a [ResolvedAsset],
    pub output: &'a Path,
    pub work: &'a Path,
    pub cancel: Arc<AtomicBool>,
    pub on_progress: Arc<dyn Fn(f32, f64) + Send + Sync>,
}

pub(crate) fn default_ratio() -> String {
    "9:16".into()
}
pub(crate) fn default_resolution() -> String {
    "1080p".into()
}
pub(crate) fn default_fps() -> u32 {
    30
}
pub(crate) fn default_speed() -> f64 {
    1.0
}
pub(crate) fn default_volume() -> f64 {
    1.0
}
pub(crate) fn default_opacity() -> f64 {
    1.0
}
pub(crate) fn default_scale() -> f64 {
    1.0
}
pub(crate) fn default_contrast() -> f64 {
    1.0
}
pub(crate) fn default_saturation() -> f64 {
    1.0
}
pub(crate) fn default_transition() -> f64 {
    0.4
}
pub(crate) fn default_font() -> String {
    "Arial".into()
}
pub(crate) fn default_font_size() -> i32 {
    42
}
pub(crate) fn default_color() -> String {
    "#FFFFFF".into()
}
pub(crate) fn default_outline() -> String {
    "#000000".into()
}
pub(crate) fn default_position() -> String {
    "bottom".into()
}

pub fn canvas_size(ratio: &str, resolution: &str) -> (i32, i32) {
    let hd = resolution != "720p";
    match (ratio, hd) {
        ("16:9", true) => (1920, 1080),
        ("16:9", false) => (1280, 720),
        ("1:1", true) => (1080, 1080),
        ("1:1", false) => (720, 720),
        ("4:5", true) => (1080, 1350),
        ("4:5", false) => (720, 900),
        (_, true) => (1080, 1920),
        (_, false) => (720, 1280),
    }
}
