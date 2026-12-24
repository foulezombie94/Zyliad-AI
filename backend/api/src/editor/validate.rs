use zyliad_core::error::AppError;
use zyliad_media::editor_runtime::sniff_media;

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
