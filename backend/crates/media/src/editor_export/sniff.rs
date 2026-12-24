use std::path::PathBuf;
use uuid::Uuid;

pub const ALLOWED_MEDIA_EXTS: &[&str] = &[
    "jpg", "png", "webp", "wav", "ogg", "mp3", "aac", "m4a", "mp4", "webm",
];

/// ADTS AAC: 12-bit sync `0xFFF`, layer bits must be `00`.
fn is_aac_adts(bytes: &[u8]) -> bool {
    bytes.len() >= 2 && bytes[0] == 0xFF && (bytes[1] & 0xF6) == 0xF0
}

/// MPEG audio frame sync with a defined layer (I/II/III). Layer `00` is reserved
/// and is how ADTS AAC is distinguished from MP3 after the shared `0xFFEx` sync.
fn is_mpeg_audio_frame(bytes: &[u8]) -> bool {
    bytes.len() >= 2 && bytes[0] == 0xFF && (bytes[1] & 0xE0) == 0xE0 && (bytes[1] & 0x06) != 0x00
}

fn synchsafe_u32(bytes: &[u8]) -> Option<u32> {
    if bytes.len() < 4 || bytes.iter().take(4).any(|byte| byte & 0x80 != 0) {
        return None;
    }
    Some(
        ((bytes[0] as u32) << 21)
            | ((bytes[1] as u32) << 14)
            | ((bytes[2] as u32) << 7)
            | (bytes[3] as u32),
    )
}

/// Byte offset of the first audio frame after an ID3v2 tag, including an optional
/// v2.4 footer. Returns `None` when the header is truncated or malformed.
pub fn id3v2_audio_offset(bytes: &[u8]) -> Option<usize> {
    if bytes.len() < 10 || !bytes.starts_with(b"ID3") {
        return None;
    }
    let major = bytes[3];
    if !(2..=4).contains(&major) {
        return None;
    }
    let flags = bytes[5];
    let size = synchsafe_u32(&bytes[6..10])? as usize;
    let mut offset = 10usize.checked_add(size)?;
    // ID3v2.4 footer flag: a second 10-byte header follows the tag body.
    if major == 4 && flags & 0x10 != 0 {
        offset = offset.checked_add(10)?;
    }
    Some(offset)
}

fn sniff_audio_frame(bytes: &[u8]) -> Option<(&'static str, &'static str)> {
    if is_aac_adts(bytes) {
        return Some(("audio", "aac"));
    }
    if is_mpeg_audio_frame(bytes) {
        return Some(("audio", "mp3"));
    }
    None
}

fn sniff_id3_tagged(bytes: &[u8]) -> Option<(&'static str, &'static str)> {
    let offset = id3v2_audio_offset(bytes)?;
    if bytes.len() < offset.saturating_add(2) {
        return None;
    }
    sniff_audio_frame(&bytes[offset..])
}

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
    // ID3-tagged files may be MP3 or ADTS AAC. Inspect the frame after the tag
    // instead of treating every `ID3` prefix as MPEG audio.
    if bytes.starts_with(b"ID3") {
        return sniff_id3_tagged(bytes);
    }
    // AAC ADTS shares the 0xFFEx sync with MPEG audio; check layer bits first.
    if let Some(kind) = sniff_audio_frame(bytes) {
        return Some(kind);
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

#[cfg(test)]
mod tests {
    use super::{id3v2_audio_offset, sniff_media};

    fn id3v2_prefix(tag_body: &[u8]) -> Vec<u8> {
        let size = tag_body.len() as u32;
        let mut out = b"ID3\x03\x00\x00".to_vec();
        out.push(((size >> 21) & 0x7F) as u8);
        out.push(((size >> 14) & 0x7F) as u8);
        out.push(((size >> 7) & 0x7F) as u8);
        out.push((size & 0x7F) as u8);
        out.extend_from_slice(tag_body);
        out
    }

    #[test]
    fn detects_mp3_id3_and_mpeg_layer_iii() {
        let mut tagged = id3v2_prefix(&[0x00, 0x00, 0x00, 0x00]);
        tagged.extend_from_slice(&[0xFF, 0xFB, 0x90, 0x00]);
        assert_eq!(sniff_media(&tagged), Some(("audio", "mp3")));
        // MPEG-1 Layer III, no CRC.
        assert_eq!(
            sniff_media(&[0xFF, 0xFB, 0x90, 0x00]),
            Some(("audio", "mp3"))
        );
        // MPEG-2 Layer III.
        assert_eq!(
            sniff_media(&[0xFF, 0xF3, 0x80, 0x00]),
            Some(("audio", "mp3"))
        );
    }

    #[test]
    fn detects_id3_tagged_aac_adts() {
        let mut tagged = id3v2_prefix(b"TIT2");
        tagged.extend_from_slice(&[0xFF, 0xF1, 0x50, 0x80]);
        assert_eq!(sniff_media(&tagged), Some(("audio", "aac")));
        assert_eq!(id3v2_audio_offset(&tagged), Some(14));
    }

    #[test]
    fn detects_aac_adts_before_generic_mpeg_sync() {
        // MPEG-4 ADTS, no CRC (layer bits 00). Previously matched MP3 via 0xFF 0xE0.
        assert_eq!(
            sniff_media(&[0xFF, 0xF1, 0x50, 0x80]),
            Some(("audio", "aac"))
        );
        // MPEG-4 ADTS with CRC.
        assert_eq!(
            sniff_media(&[0xFF, 0xF0, 0x50, 0x80]),
            Some(("audio", "aac"))
        );
        // MPEG-2 ADTS, no CRC.
        assert_eq!(
            sniff_media(&[0xFF, 0xF9, 0x50, 0x80]),
            Some(("audio", "aac"))
        );
        // MPEG-2 ADTS with CRC.
        assert_eq!(
            sniff_media(&[0xFF, 0xF8, 0x50, 0x80]),
            Some(("audio", "aac"))
        );
    }

    #[test]
    fn detects_wav_and_ogg() {
        let mut wav = b"RIFF".to_vec();
        wav.extend_from_slice(&[0x24, 0x00, 0x00, 0x00]);
        wav.extend_from_slice(b"WAVE");
        wav.extend_from_slice(b"fmt ");
        assert_eq!(sniff_media(&wav), Some(("audio", "wav")));
        assert_eq!(sniff_media(b"OggS\x00\x02"), Some(("audio", "ogg")));
    }

    #[test]
    fn rejects_truncated_and_malformed_headers() {
        assert_eq!(sniff_media(&[]), None);
        assert_eq!(sniff_media(&[0xFF]), None);
        assert_eq!(sniff_media(&[0xFF, 0x00]), None);
        assert_eq!(sniff_media(&[0xFF, 0xE0]), None);
        assert_eq!(sniff_media(b"RIFF"), None);
        assert_eq!(sniff_media(b"RIFF\x00\x00\x00\x00WAV"), None);
        assert_eq!(sniff_media(b"Ogg"), None);
        assert_eq!(sniff_media(b"ID"), None);
        assert_eq!(sniff_media(b"not-a-media-file"), None);
        assert_eq!(sniff_media(&[0x00, 0x00, 0x00, 0x00]), None);
        // Bare or truncated ID3 is ambiguous until the following frame is visible.
        assert_eq!(sniff_media(b"ID3\x03\x00\x00\x00"), None);
        assert_eq!(sniff_media(b"ID3\x03\x00\x00\x00\x00\x00\x00"), None);
        let mut truncated_aac = id3v2_prefix(&[0x00; 8]);
        truncated_aac.extend_from_slice(&[0xFF]);
        assert_eq!(sniff_media(&truncated_aac), None);
        let mut unknown_frame = id3v2_prefix(&[]);
        unknown_frame.extend_from_slice(&[0x00, 0x00]);
        assert_eq!(sniff_media(&unknown_frame), None);
    }
}
