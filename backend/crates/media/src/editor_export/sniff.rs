use std::path::PathBuf;
use uuid::Uuid;

pub const ALLOWED_MEDIA_EXTS: &[&str] = &[
    "jpg", "png", "webp", "wav", "ogg", "mp3", "aac", "m4a", "mp4", "webm",
];

pub fn sniff_media(bytes: &[u8]) -> Option<(&'static str, &'static str)> {
    if bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
        return Some(("image", "jpg"));
    }
    if bytes.starts_with(&[0x89, b'P', b'N', b'G']) {
        return Some(("image", "png"));
    }
    if bytes.len() >= 12 && bytes.starts_with(b"RIFF") && &bytes[8..12] == b"WEBP" {
        return Some(("image", "webp"));
    }
    if bytes.len() >= 12 && bytes.starts_with(b"RIFF") && &bytes[8..12] == b"WAVE" {
        return Some(("audio", "wav"));
    }
    if bytes.starts_with(b"OggS") {
        return Some(("audio", "ogg"));
    }
    if bytes.starts_with(b"ID3")
        || (bytes.len() >= 2 && bytes[0] == 0xFF && bytes[1] & 0xE0 == 0xE0)
    {
        return Some(("audio", "mp3"));
    }
    if bytes.len() >= 2 && bytes[0] == 0xFF && (bytes[1] & 0xF6) == 0xF0 {
        return Some(("audio", "aac"));
    }
    if bytes.len() >= 12 && &bytes[4..8] == b"ftyp" {
        let brand = &bytes[8..12];
        if brand == b"M4A " || brand == b"mp42" && bytes.windows(4).any(|w| w == b"M4A ") {
            return Some(("audio", "m4a"));
        }
        return Some(("video", "mp4"));
    }
    if bytes.starts_with(&[0x1A, 0x45, 0xDF, 0xA3]) {
        return Some(("video", "webm"));
    }
    None
}

pub fn allowed_media_ext(ext: &str) -> Option<&'static str> {
    let lowered = ext.trim().trim_start_matches('.').to_ascii_lowercase();
    ALLOWED_MEDIA_EXTS
        .iter()
        .copied()
        .find(|allowed| *allowed == lowered)
}

pub fn temp_upload_path(id: Uuid) -> PathBuf {
    std::env::temp_dir().join(format!("zyliad-upload-{id}"))
}
