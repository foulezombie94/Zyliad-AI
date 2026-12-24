use super::*;
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;
use std::sync::Arc;

async fn make_sample(ffmpeg: &str, dir: &Path) -> anyhow::Result<(PathBuf, PathBuf, PathBuf)> {
    tokio::fs::create_dir_all(dir).await?;
    let video = dir.join("clip.mp4");
    let image = dir.join("still.png");
    let audio = dir.join("tone.wav");
    crate::ffmpeg::run_ffmpeg(
        ffmpeg,
        &[
            "-y",
            "-f",
            "lavfi",
            "-i",
            "color=c=blue:s=640x360:d=2",
            "-f",
            "lavfi",
            "-i",
            "sine=frequency=440:duration=2",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-shortest",
            video.to_str().unwrap(),
        ],
        "test video",
    )
    .await?;
    crate::ffmpeg::run_ffmpeg(
        ffmpeg,
        &[
            "-y",
            "-f",
            "lavfi",
            "-i",
            "color=c=red:s=640x360:d=1",
            "-frames:v",
            "1",
            image.to_str().unwrap(),
        ],
        "test image",
    )
    .await?;
    crate::ffmpeg::run_ffmpeg(
        ffmpeg,
        &[
            "-y",
            "-f",
            "lavfi",
            "-i",
            "sine=frequency=220:duration=3",
            audio.to_str().unwrap(),
        ],
        "test audio",
    )
    .await?;
    Ok((video, image, audio))
}

fn sample_clip(asset_id: &str, start: f64, out_point: f64) -> ExportClip {
    ExportClip {
        id: asset_id.into(),
        asset_id: Some(asset_id.into()),
        start,
        in_point: 0.0,
        out_point,
        speed: 1.0,
        volume: 1.0,
        opacity: 1.0,
        fade_in: 0.1,
        fade_out: 0.1,
        scale: 1.0,
        brightness: 0.05,
        contrast: 1.05,
        saturation: 1.1,
        blur: 0.0,
        transition: "fade".into(),
        transition_duration: 0.3,
        loop_audio: false,
        text: None,
        style: None,
    }
}

#[tokio::test]
async fn renders_short_timeline_720p_and_1080p() {
    let ffmpeg = "ffmpeg";
    let root = std::env::temp_dir().join("zyliad-edit-test");
    let _ = tokio::fs::remove_dir_all(&root).await;
    let (video, image, audio) = make_sample(ffmpeg, &root).await.expect("sample media");
    let assets = vec![
        ResolvedAsset {
            id: "v1".into(),
            kind: "video".into(),
            path: video,
        },
        ResolvedAsset {
            id: "i1".into(),
            kind: "image".into(),
            path: image,
        },
        ResolvedAsset {
            id: "a1".into(),
            kind: "audio".into(),
            path: audio,
        },
    ];
    for (resolution, name) in [("720p", "out-720.mp4"), ("1080p", "out-1080.mp4")] {
        let timeline = TimelineExport {
            ratio: "9:16".into(),
            resolution: resolution.into(),
            fps: 30,
            duration: 3.0,
            assets: vec![],
            tracks: vec![
                ExportTrack {
                    kind: "video".into(),
                    hidden: false,
                    muted: true,
                    clips: vec![sample_clip("v1", 0.0, 2.0)],
                },
                ExportTrack {
                    kind: "image".into(),
                    hidden: false,
                    muted: true,
                    clips: vec![sample_clip("i1", 2.0, 1.0)],
                },
                ExportTrack {
                    kind: "music".into(),
                    hidden: false,
                    muted: false,
                    clips: vec![{
                        let mut clip = sample_clip("a1", 0.0, 3.0);
                        clip.loop_audio = true;
                        clip.volume = 0.3;
                        clip
                    }],
                },
                ExportTrack {
                    kind: "subtitle".into(),
                    hidden: false,
                    muted: false,
                    clips: vec![{
                        let mut clip = sample_clip("v1", 0.2, 1.5);
                        clip.asset_id = None;
                        clip.text = Some("Zyliad".into());
                        clip
                    }],
                },
            ],
        };
        let output = root.join(name);
        let work = root.join(format!("work-{resolution}"));
        let progress = Arc::new(std::sync::Mutex::new(0.0f32));
        let progress_clone = progress.clone();
        render_timeline(TimelineRender {
            ffmpeg,
            timeline: &timeline,
            assets: &assets,
            output: &output,
            work: &work,
            cancel: Arc::new(AtomicBool::new(false)),
            on_progress: Arc::new(move |value, _| {
                *progress_clone.lock().unwrap() = value;
            }),
        })
        .await
        .unwrap_or_else(|err| panic!("{resolution} render failed: {err}"));
        let meta = tokio::fs::metadata(&output).await.expect("output file");
        assert!(meta.len() > 1000, "{resolution} export too small");
        assert!(*progress.lock().unwrap() >= 0.99);
    }
}
