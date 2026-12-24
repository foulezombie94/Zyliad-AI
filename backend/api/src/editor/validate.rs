use zyliad_core::error::AppError;
use zyliad_media::edit::TimelineExport;
use zyliad_media::editor_runtime::sniff_media;

pub(crate) const MAX_TRACKS: usize = 8;
pub(crate) const MAX_CLIPS: usize = 40;
pub(crate) const MAX_ASSETS: usize = 40;
pub(crate) const MAX_DURATION_SECONDS: f64 = 600.0;
pub(crate) const MAX_TIMELINE_BYTES: usize = 256 * 1024;
pub(crate) const MAX_DOCUMENT_BYTES: usize = 512 * 1024;
pub(crate) const MAX_DOCUMENT_DEPTH: usize = 8;

const ALLOWED_EXTS: &[&str] = &[
    "jpg", "png", "webp", "wav", "ogg", "mp3", "aac", "m4a", "mp4", "webm",
];

pub(crate) fn mime_for_ext(ext: &str) -> &'static str {
    match ext {
        "jpg" => "image/jpeg",
        "png" => "image/png",
        "webp" => "image/webp",
        "wav" => "audio/wav",
        "ogg" => "audio/ogg",
        "mp3" => "audio/mpeg",
        "aac" => "audio/aac",
        "m4a" => "audio/mp4",
        "mp4" => "video/mp4",
        "webm" => "video/webm",
        _ => "application/octet-stream",
    }
}

pub(crate) fn max_bytes_for_kind(kind: &str) -> u64 {
    match kind {
        "audio" => 15 * 1024 * 1024,
        "image" => 15 * 1024 * 1024,
        _ => 80 * 1024 * 1024,
    }
}

pub(crate) fn classify_upload(
    kind: &str,
    header: &[u8],
) -> Result<(String, &'static str), AppError> {
    let Some((sniff_kind, ext)) = sniff_media(header) else {
        return Err(AppError::BadRequest(
            "Le contenu du fichier ne correspond pas à un média accepté.".into(),
        ));
    };
    if kind == "audio" && sniff_kind != "audio" {
        return Err(AppError::BadRequest(
            "Les fichiers vidéo ne sont pas acceptés dans l'import audio.".into(),
        ));
    }
    if kind == "image" && sniff_kind != "image" {
        return Err(AppError::BadRequest(
            "Le fichier n'est pas une image valide.".into(),
        ));
    }
    if kind == "video" && sniff_kind != "video" {
        return Err(AppError::BadRequest(
            "Le fichier n'est pas une vidéo valide.".into(),
        ));
    }
    Ok((sniff_kind.into(), ext))
}

pub(crate) fn sanitize_key(key: &str) -> Result<String, AppError> {
    let clean: String = key
        .chars()
        .filter(|ch| ch.is_ascii_alphanumeric() || *ch == '-' || *ch == '_')
        .take(80)
        .collect();
    if clean.is_empty() {
        return Err(AppError::BadRequest("Clé de montage invalide.".into()));
    }
    Ok(clean)
}

pub(crate) fn sanitize_ext(ext: &str) -> Result<&str, AppError> {
    if ALLOWED_EXTS.contains(&ext) {
        Ok(ext)
    } else {
        Err(AppError::NotFound("Fichier introuvable.".into()))
    }
}

pub(crate) fn editor_write_token<'a>(
    service_token: Option<&'a str>,
    user_token: &'a str,
) -> &'a str {
    service_token
        .filter(|token| !token.is_empty())
        .unwrap_or(user_token)
}

fn clip_timeline_end(start: f64, in_point: f64, out_point: f64, speed: f64) -> f64 {
    let source = (out_point - in_point).max(0.1);
    start.max(0.0) + source / speed.clamp(0.25, 4.0)
}

pub(crate) fn validate_timeline(timeline: &TimelineExport) -> Result<(), AppError> {
    if timeline.tracks.len() > MAX_TRACKS {
        return Err(AppError::BadRequest(
            "Trop de pistes dans le montage.".into(),
        ));
    }
    if timeline.assets.len() > MAX_ASSETS {
        return Err(AppError::BadRequest(
            "Trop de médias dans le montage.".into(),
        ));
    }
    let clip_count: usize = timeline.tracks.iter().map(|track| track.clips.len()).sum();
    if clip_count > MAX_CLIPS {
        return Err(AppError::BadRequest(
            "Trop de plans dans le montage.".into(),
        ));
    }
    if !timeline.duration.is_finite() || timeline.duration > MAX_DURATION_SECONDS {
        return Err(AppError::BadRequest("Durée de montage invalide.".into()));
    }
    let mut computed: f64 = 0.0;
    for track in &timeline.tracks {
        for clip in &track.clips {
            if ![clip.start, clip.in_point, clip.out_point, clip.speed]
                .iter()
                .all(|value| value.is_finite())
            {
                return Err(AppError::BadRequest("Coupe invalide.".into()));
            }
            if clip.start < 0.0 || clip.start > MAX_DURATION_SECONDS {
                return Err(AppError::BadRequest("Coupe invalide.".into()));
            }
            computed = computed.max(clip_timeline_end(
                clip.start,
                clip.in_point,
                clip.out_point,
                clip.speed,
            ));
        }
    }
    if computed > MAX_DURATION_SECONDS {
        return Err(AppError::BadRequest("Durée de montage invalide.".into()));
    }
    let encoded = serde_json::to_vec(timeline).map_err(|err| AppError::Other(err.into()))?;
    if encoded.len() > MAX_TIMELINE_BYTES {
        return Err(AppError::BadRequest("Montage trop volumineux.".into()));
    }
    Ok(())
}

fn json_exceeds_depth(value: &serde_json::Value, max_depth: usize) -> bool {
    let mut stack = vec![(value, 1usize)];
    while let Some((node, depth)) = stack.pop() {
        if depth > max_depth {
            return true;
        }
        match node {
            serde_json::Value::Array(items) => {
                for item in items {
                    stack.push((item, depth + 1));
                }
            }
            serde_json::Value::Object(map) => {
                for item in map.values() {
                    stack.push((item, depth + 1));
                }
            }
            _ => {}
        }
    }
    false
}

pub(crate) fn validate_document(document: &serde_json::Value) -> Result<(), AppError> {
    if json_exceeds_depth(document, MAX_DOCUMENT_DEPTH) {
        return Err(AppError::BadRequest("Document trop imbriqué.".into()));
    }
    let encoded = serde_json::to_vec(document).map_err(|err| AppError::Other(err.into()))?;
    if encoded.len() > MAX_DOCUMENT_BYTES {
        return Err(AppError::BadRequest("Document trop volumineux.".into()));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{
        editor_write_token, sanitize_ext, validate_document, validate_timeline, MAX_CLIPS,
        MAX_DOCUMENT_BYTES, MAX_DOCUMENT_DEPTH,
    };
    use zyliad_media::edit::{ExportClip, ExportTrack, TimelineExport};

    fn sample_clip() -> ExportClip {
        ExportClip {
            id: "c1".into(),
            asset_id: Some("a1".into()),
            start: 0.0,
            in_point: 0.0,
            out_point: 1.0,
            speed: 1.0,
            volume: 1.0,
            opacity: 1.0,
            fade_in: 0.0,
            fade_out: 0.0,
            scale: 1.0,
            brightness: 0.0,
            contrast: 1.0,
            saturation: 1.0,
            blur: 0.0,
            transition: "none".into(),
            transition_duration: 0.4,
            loop_audio: false,
            text: None,
            style: None,
        }
    }

    fn timeline_with_clips(count: usize) -> TimelineExport {
        TimelineExport {
            ratio: "9:16".into(),
            resolution: "1080p".into(),
            fps: 30,
            duration: 10.0,
            assets: Vec::new(),
            tracks: vec![ExportTrack {
                kind: "video".into(),
                hidden: false,
                muted: false,
                clips: (0..count).map(|_| sample_clip()).collect(),
            }],
        }
    }

    #[test]
    fn rejects_timeline_over_clip_cap() {
        assert!(validate_timeline(&timeline_with_clips(MAX_CLIPS)).is_ok());
        assert!(validate_timeline(&timeline_with_clips(MAX_CLIPS + 1)).is_err());
    }

    #[test]
    fn rejects_timeline_over_duration() {
        let mut timeline = timeline_with_clips(1);
        timeline.duration = 601.0;
        assert!(validate_timeline(&timeline).is_err());
        timeline.duration = 10.0;
        timeline.tracks[0].clips[0].out_point = 700.0;
        assert!(validate_timeline(&timeline).is_err());
    }

    #[test]
    fn rejects_deep_or_large_documents() {
        let mut nested = serde_json::json!("leaf");
        for _ in 0..MAX_DOCUMENT_DEPTH {
            nested = serde_json::json!({ "child": nested });
        }
        assert!(validate_document(&nested).is_err());
        let ok = serde_json::json!({ "tracks": [], "assets": [] });
        assert!(validate_document(&ok).is_ok());
        let huge = serde_json::json!({ "blob": "x".repeat(MAX_DOCUMENT_BYTES) });
        assert!(validate_document(&huge).is_err());
    }

    #[test]
    fn write_token_fails_closed_when_missing() {
        assert_eq!(editor_write_token(None, "user"), "user");
        assert_eq!(editor_write_token(Some("service"), "user"), "service");
    }

    #[test]
    fn rejects_path_like_extensions() {
        assert!(sanitize_ext("mp4").is_ok());
        assert!(sanitize_ext("../mp4").is_err());
        assert!(sanitize_ext("mp4/../../x").is_err());
    }
}
