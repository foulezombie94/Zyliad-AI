use super::ffmpeg_process::{pick_encoder, probe_has_audio, run_ffmpeg_progress};
use super::subtitles::write_ass;
use super::timeline_math::{
    atempo_chain, clip_timeline_duration, escape_filter_path, path_arg, timeline_duration,
};
use super::types::*;
use std::sync::atomic::Ordering;

const MAX_TIMELINE_DURATION: f64 = 600.0;
const MAX_TIMELINE_TRACKS: usize = 32;
const MAX_TIMELINE_CLIPS: usize = 200;

pub async fn render_timeline(request: TimelineRender<'_>) -> anyhow::Result<f64> {
    if request.cancel.load(Ordering::Relaxed) {
        anyhow::bail!("Export annulé.");
    }
    validate_timeline_limits(request.timeline)?;
    tokio::fs::create_dir_all(request.work).await?;
    let (width, height) = canvas_size(&request.timeline.ratio, &request.timeline.resolution);
    let fps = if request.timeline.fps == 24 { 24 } else { 30 };
    let duration = timeline_duration(request.timeline).max(0.2);
    if !duration.is_finite() || duration > MAX_TIMELINE_DURATION {
        anyhow::bail!("Durée de timeline trop longue.");
    }
    (request.on_progress)(0.02, 0.0);

    let encoder = pick_encoder(request.ffmpeg).await;
    let ass_path = request.work.join("subs.ass");
    let wrote_subs = write_ass(&ass_path, request.timeline, width, height).await?;

    let mut args: Vec<String> = vec!["-y".into(), "-hide_banner".into()];
    let mut input_index = 0usize;
    let mut clip_inputs: Vec<ClipInput> = Vec::new();

    args.push("-f".into());
    args.push("lavfi".into());
    args.push("-i".into());
    args.push(format!(
        "color=c=black:s={width}x{height}:d={duration:.3}:r={fps}"
    ));
    let canvas_index = input_index;
    input_index += 1;

    let visual_tracks: Vec<&ExportTrack> = request
        .timeline
        .tracks
        .iter()
        .filter(|track| matches!(track.kind.as_str(), "video" | "image") && !track.hidden)
        .collect();

    for track in &visual_tracks {
        let mut clips = track.clips.clone();
        clips.sort_by(|a, b| {
            a.start
                .partial_cmp(&b.start)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        for clip in clips {
            let Some(asset_id) = clip.asset_id.as_deref() else {
                continue;
            };
            let Some(asset) = request.assets.iter().find(|item| item.id == asset_id) else {
                anyhow::bail!("Média {asset_id} introuvable pour l'export.");
            };
            if !asset.path.exists() {
                tracing::error!("missing media file {}", asset.path.display());
                anyhow::bail!("Média introuvable pour l'export.");
            }
            let clip_duration = clip_timeline_duration(&clip);
            if asset.kind == "image" || track.kind == "image" {
                args.push("-loop".into());
                args.push("1".into());
                args.push("-t".into());
                args.push(format!("{clip_duration:.3}"));
                args.push("-i".into());
                args.push(path_arg(&asset.path));
            } else {
                args.push("-i".into());
                args.push(path_arg(&asset.path));
            }
            let is_image = asset.kind == "image" || track.kind == "image";
            let has_audio =
                !is_image && !track.muted && probe_has_audio(request.ffmpeg, &asset.path).await;
            clip_inputs.push(ClipInput {
                input: input_index,
                kind: if is_image {
                    "image".into()
                } else {
                    "video".into()
                },
                track_kind: track.kind.clone(),
                clip,
                has_audio,
            });
            input_index += 1;
        }
    }

    let audio_tracks: Vec<&ExportTrack> = request
        .timeline
        .tracks
        .iter()
        .filter(|track| matches!(track.kind.as_str(), "voice" | "music" | "video") && !track.muted)
        .collect();

    let mut audio_inputs: Vec<AudioInput> = Vec::new();
    for track in audio_tracks {
        if track.kind == "video" {
            continue;
        }
        for clip in &track.clips {
            let Some(asset_id) = clip.asset_id.as_deref() else {
                continue;
            };
            let Some(asset) = request.assets.iter().find(|item| item.id == asset_id) else {
                anyhow::bail!("Audio {asset_id} introuvable pour l'export.");
            };
            if clip.loop_audio {
                args.push("-stream_loop".into());
                args.push("-1".into());
            }
            args.push("-i".into());
            args.push(path_arg(&asset.path));
            audio_inputs.push(AudioInput {
                input: input_index,
                clip: clip.clone(),
                from_video: false,
            });
            input_index += 1;
        }
    }

    for item in &clip_inputs {
        if item.has_audio && item.clip.volume > 0.001 {
            audio_inputs.push(AudioInput {
                input: item.input,
                clip: item.clip.clone(),
                from_video: true,
            });
        }
    }

    let mut filters = Vec::new();
    filters.push(format!(
        "[{canvas_index}:v]fps={fps},format=yuv420p,setsar=1[base0]"
    ));

    let mut last_label = "base0".to_string();
    for (index, item) in clip_inputs.iter().enumerate() {
        let clip = &item.clip;
        let start = clip.start.max(0.0);
        let length = clip_timeline_duration(clip);
        let end = start + length;
        let speed = clip.speed.clamp(0.25, 4.0);
        let scale = clip.scale.clamp(0.2, 3.0);
        let opacity = clip.opacity.clamp(0.0, 1.0);
        let fade_in = clip.fade_in.max(0.0).min(length / 2.0);
        let fade_out = clip.fade_out.max(0.0).min(length / 2.0);
        let mut chain = if item.kind == "image" {
            format!(
                "[{}:v]scale={width}:{height}:force_original_aspect_ratio=decrease,pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps={fps},trim=duration={length:.3},setpts=PTS-STARTPTS",
                item.input
            )
        } else {
            format!(
                "[{}:v]trim=start={:.3}:end={:.3},setpts=PTS-STARTPTS,setpts=PTS/{speed:.4},scale={width}:{height}:force_original_aspect_ratio=decrease,pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps={fps}",
                item.input,
                clip.in_point.max(0.0),
                clip.out_point.max(clip.in_point + 0.1)
            )
        };
        if (scale - 1.0).abs() > 0.01 {
            chain.push_str(&format!(
                ",scale=iw*{scale:.3}:ih*{scale:.3},crop={width}:{height}"
            ));
        }
        if clip.brightness.abs() > 0.001
            || (clip.contrast - 1.0).abs() > 0.001
            || (clip.saturation - 1.0).abs() > 0.001
        {
            chain.push_str(&format!(
                ",eq=brightness={:.3}:contrast={:.3}:saturation={:.3}",
                clip.brightness.clamp(-1.0, 1.0),
                clip.contrast.clamp(0.0, 3.0),
                clip.saturation.clamp(0.0, 3.0)
            ));
        }
        if clip.blur > 0.05 {
            chain.push_str(&format!(",gblur=sigma={:.2}", clip.blur.clamp(0.0, 20.0)));
        }
        if fade_in > 0.01 {
            chain.push_str(&format!(",fade=t=in:st=0:d={fade_in:.3}"));
        }
        if fade_out > 0.01 {
            chain.push_str(&format!(
                ",fade=t=out:st={:.3}:d={fade_out:.3}",
                (length - fade_out).max(0.0)
            ));
        }
        match clip.transition.as_str() {
            "fade" | "dissolve" if clip.transition_duration > 0.05 => {
                let td = clip.transition_duration.min(length / 2.0);
                chain.push_str(&format!(
                    ",fade=t=out:st={:.3}:d={td:.3}",
                    (length - td).max(0.0)
                ));
            }
            "wipe" if clip.transition_duration > 0.05 => {
                let td = clip.transition_duration.min(length / 2.0);
                let st = (length - td).max(0.0);
                chain.push_str(&format!(
                    ",crop=w='max(2,iw*(1-max(0,(t-{st:.3})/{td:.3})))':h=ih:x=0:y=0,pad={width}:{height}:0:(oh-ih)/2"
                ));
            }
            "zoom" if clip.transition_duration > 0.05 => {
                let td = clip.transition_duration.min(length / 2.0);
                let st = (length - td).max(0.0);
                chain.push_str(&format!(
                    ",scale=w='iw*(1+0.18*max(0,(t-{st:.3})/{td:.3}))':h='ih*(1+0.18*max(0,(t-{st:.3})/{td:.3}))':eval=frame,crop={width}:{height}"
                ));
            }
            _ => {}
        }
        if opacity < 0.999 {
            chain.push_str(&format!(
                ",format=yuva420p,colorchannelmixer=aa={opacity:.3}"
            ));
        } else {
            chain.push_str(",format=yuv420p");
        }
        chain.push_str(&format!(",setpts=PTS-STARTPTS+{start:.3}/TB[v{index}]"));
        filters.push(chain);

        let next = format!("base{}", index + 1);
        filters.push(format!(
            "[{last_label}][v{index}]overlay=0:0:eof_action=pass:enable='between(t,{start:.3},{end:.3})'[{next}]"
        ));
        last_label = next;
    }

    let video_out = if wrote_subs {
        let escaped = escape_filter_path(&ass_path);
        filters.push(format!("[{last_label}]ass='{escaped}'[vout]"));
        "vout".to_string()
    } else {
        last_label
    };

    let mut audio_labels = Vec::new();
    for (index, item) in audio_inputs.iter().enumerate() {
        let clip = &item.clip;
        let length = clip_timeline_duration(clip);
        let speed = clip.speed.clamp(0.25, 4.0);
        let delay_ms = (clip.start.max(0.0) * 1000.0).round() as i64;
        let volume = clip.volume.clamp(0.0, 2.0);
        let fade_in = clip.fade_in.max(0.0).min(length / 2.0);
        let fade_out = clip.fade_out.max(0.0).min(length / 2.0);
        let mut chain = if item.from_video {
            format!(
                "[{}:a]atrim=start={:.3}:end={:.3},asetpts=PTS-STARTPTS",
                item.input,
                clip.in_point.max(0.0),
                clip.out_point.max(clip.in_point + 0.1)
            )
        } else if clip.loop_audio {
            format!(
                "[{}:a]atrim=start=0:duration={length:.3},asetpts=PTS-STARTPTS",
                item.input
            )
        } else {
            format!(
                "[{}:a]atrim=start={:.3}:end={:.3},asetpts=PTS-STARTPTS",
                item.input,
                clip.in_point.max(0.0),
                clip.out_point.max(clip.in_point + 0.1)
            )
        };
        for tempo in atempo_chain(speed) {
            chain.push_str(&format!(",atempo={tempo:.4}"));
        }
        chain.push_str(&format!(",volume={volume:.3}"));
        if fade_in > 0.01 {
            chain.push_str(&format!(",afade=t=in:st=0:d={fade_in:.3}"));
        }
        if fade_out > 0.01 {
            chain.push_str(&format!(
                ",afade=t=out:st={:.3}:d={fade_out:.3}",
                (length - fade_out).max(0.0)
            ));
        }
        chain.push_str(&format!(
            ",adelay={delay_ms}|{delay_ms},aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo[a{index}]"
        ));
        filters.push(chain);
        audio_labels.push(format!("[a{index}]"));
    }

    let audio_out = if audio_labels.is_empty() {
        filters.push(format!(
            "anullsrc=r=44100:cl=stereo,atrim=duration={duration:.3},asetpts=PTS-STARTPTS[aout]"
        ));
        "aout".to_string()
    } else if audio_labels.len() == 1 {
        filters.push(format!(
            "{}apad=whole_dur={duration:.3},atrim=duration={duration:.3}[aout]",
            audio_labels[0]
        ));
        "aout".to_string()
    } else {
        filters.push(format!(
            "{}amix=inputs={}:duration=longest:dropout_transition=0:normalize=0,apad=whole_dur={duration:.3},atrim=duration={duration:.3}[aout]",
            audio_labels.join(""),
            audio_labels.len()
        ));
        "aout".to_string()
    };

    let filter = filters.join(";");
    args.push("-filter_complex".into());
    args.push(filter);
    args.push("-map".into());
    args.push(format!("[{video_out}]"));
    args.push("-map".into());
    args.push(format!("[{audio_out}]"));
    args.push("-c:v".into());
    args.push(encoder.clone());
    if encoder == "libx264" {
        args.push("-preset".into());
        args.push("veryfast".into());
        args.push("-crf".into());
        args.push("20".into());
    } else {
        args.push("-preset".into());
        args.push("fast".into());
        args.push("-b:v".into());
        args.push(if request.timeline.resolution == "720p" {
            "6M".into()
        } else {
            "10M".into()
        });
    }
    args.push("-threads".into());
    args.push("2".into());
    args.push("-filter_threads".into());
    args.push("1".into());
    args.push("-pix_fmt".into());
    args.push("yuv420p".into());
    args.push("-r".into());
    args.push(fps.to_string());
    args.push("-c:a".into());
    args.push("aac".into());
    args.push("-b:a".into());
    args.push("192k".into());
    args.push("-movflags".into());
    args.push("+faststart".into());
    args.push("-t".into());
    args.push(format!("{duration:.3}"));
    args.push("-progress".into());
    args.push("pipe:1".into());
    args.push("-nostats".into());
    args.push(path_arg(request.output));

    (request.on_progress)(0.05, 0.0);
    run_ffmpeg_progress(
        request.ffmpeg,
        &args,
        duration,
        request.cancel.clone(),
        request.on_progress.clone(),
    )
    .await?;
    (request.on_progress)(1.0, duration);
    Ok(duration)
}

fn validate_timeline_limits(timeline: &super::types::TimelineExport) -> anyhow::Result<()> {
    if timeline.tracks.len() > MAX_TIMELINE_TRACKS {
        anyhow::bail!("Trop de pistes dans la timeline.");
    }
    let clip_count: usize = timeline.tracks.iter().map(|track| track.clips.len()).sum();
    if clip_count > MAX_TIMELINE_CLIPS {
        anyhow::bail!("Trop de clips dans la timeline.");
    }
    if timeline.duration.is_finite() && timeline.duration > MAX_TIMELINE_DURATION {
        anyhow::bail!("Durée de timeline trop longue.");
    }
    if !timeline.duration.is_finite() && timeline.duration != 0.0 {
        anyhow::bail!("Durée de timeline invalide.");
    }
    Ok(())
}

struct ClipInput {
    input: usize,
    kind: String,
    #[allow(dead_code)]
    track_kind: String,
    clip: ExportClip,
    has_audio: bool,
}

struct AudioInput {
    input: usize,
    clip: ExportClip,
    from_video: bool,
}
