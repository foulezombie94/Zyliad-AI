use super::render::render_timeline;
use super::types::*;
use std::sync::atomic::AtomicBool;
use std::sync::Arc;

pub async fn render_edit(request: EditRender<'_>) -> anyhow::Result<f64> {
    if request.clips.is_empty() {
        anyhow::bail!("Aucun plan à monter.");
    }

    let mut assets = Vec::new();
    let mut tracks_video = Vec::new();
    let mut tracks_voice = Vec::new();
    let mut tracks_subs = Vec::new();
    let mut cursor = 0.0;

    for (index, clip) in request.clips.iter().enumerate() {
        let duration = (clip.out_point - clip.in_point).max(0.1);
        let video_id = format!("legacy-video-{index}");
        assets.push(ExportAsset {
            id: video_id.clone(),
            kind: "video".into(),
            asset_id: None,
            upload_id: None,
        });
        tracks_video.push(ExportClip {
            id: format!("v-{index}"),
            asset_id: Some(video_id.clone()),
            start: cursor,
            in_point: clip.in_point,
            out_point: clip.out_point,
            speed: 1.0,
            volume: 0.0,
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
        });
        if clip.voice_path.is_some() {
            let voice_id = format!("legacy-voice-{index}");
            assets.push(ExportAsset {
                id: voice_id.clone(),
                kind: "audio".into(),
                asset_id: None,
                upload_id: None,
            });
            if !request.voice_muted {
                tracks_voice.push(ExportClip {
                    id: format!("a-{index}"),
                    asset_id: Some(voice_id),
                    start: cursor,
                    in_point: clip.in_point,
                    out_point: clip.out_point,
                    speed: 1.0,
                    volume: request.voice_volume as f64,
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
                });
            }
        }
        if request.subtitles && !clip.dialogue.trim().is_empty() {
            tracks_subs.push(ExportClip {
                id: format!("s-{index}"),
                asset_id: None,
                start: cursor,
                in_point: 0.0,
                out_point: duration,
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
                text: Some(clip.dialogue.clone()),
                style: None,
            });
        }
        cursor += duration;
    }

    let mut resolved = Vec::new();
    for (index, clip) in request.clips.iter().enumerate() {
        resolved.push(ResolvedAsset {
            id: format!("legacy-video-{index}"),
            kind: "video".into(),
            path: clip.video_path.clone(),
        });
        if let Some(voice) = &clip.voice_path {
            resolved.push(ResolvedAsset {
                id: format!("legacy-voice-{index}"),
                kind: "audio".into(),
                path: voice.clone(),
            });
        }
    }

    let mut tracks = vec![ExportTrack {
        kind: "video".into(),
        hidden: false,
        muted: true,
        clips: tracks_video,
    }];
    if !tracks_voice.is_empty() {
        tracks.push(ExportTrack {
            kind: "voice".into(),
            hidden: false,
            muted: request.voice_muted,
            clips: tracks_voice,
        });
    }
    if let Some(music) = request.music_path.filter(|_| !request.music_muted) {
        let music_id = "legacy-music".to_string();
        resolved.push(ResolvedAsset {
            id: music_id.clone(),
            kind: "audio".into(),
            path: music.to_path_buf(),
        });
        tracks.push(ExportTrack {
            kind: "music".into(),
            hidden: false,
            muted: false,
            clips: vec![ExportClip {
                id: "music".into(),
                asset_id: Some(music_id),
                start: 0.0,
                in_point: 0.0,
                out_point: cursor,
                speed: 1.0,
                volume: request.music_volume as f64,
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
                loop_audio: true,
                text: None,
                style: None,
            }],
        });
    }
    if !tracks_subs.is_empty() {
        tracks.push(ExportTrack {
            kind: "subtitle".into(),
            hidden: false,
            muted: false,
            clips: tracks_subs,
        });
    }

    let timeline = TimelineExport {
        ratio: "9:16".into(),
        resolution: "1080p".into(),
        fps: 30,
        duration: cursor,
        assets,
        tracks,
    };
    let work = request.output.with_extension("work");
    tokio::fs::create_dir_all(&work).await?;
    let cancel = Arc::new(AtomicBool::new(false));
    let result = render_timeline(TimelineRender {
        ffmpeg: request.ffmpeg,
        timeline: &timeline,
        assets: &resolved,
        output: request.output,
        work: &work,
        cancel,
        on_progress: Arc::new(|_, _| {}),
    })
    .await;
    let _ = tokio::fs::remove_dir_all(&work).await;
    result
}
