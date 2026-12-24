use std::path::Path;
use std::process::Stdio;
use std::time::Duration;

use tokio::io::AsyncReadExt;
use tokio::process::Command;
use zyliad_story::Shot;

const FFMPEG_TIMEOUT: Duration = Duration::from_secs(600);

pub fn dimensions_for(format: &str) -> (i32, i32) {
    match format {
        "horizontal" => (1920, 1080),
        "square" => (1080, 1080),
        _ => (1080, 1920),
    }
}

pub fn aspect_ratio(format: &str) -> &'static str {
    match format {
        "horizontal" => "16:9",
        "square" => "1:1",
        _ => "9:16",
    }
}

pub async fn render_shot_clip(
    ffmpeg: &str,
    shot: &Shot,
    output: &Path,
    width: i32,
    height: i32,
    with_subtitles: bool,
) -> anyhow::Result<()> {
    let font = r"C\:/Windows/Fonts/georgia.ttf";
    let wrap = if width < height { 26 } else { 42 };
    let title_lines = wrap_lines(&shot.action, wrap);
    let dialogue_lines = if !with_subtitles || shot.dialogue.trim() == shot.action.trim() {
        Vec::new()
    } else {
        wrap_lines(&shot.dialogue, wrap)
    };
    let camera = escape_drawtext(&format!("{} · {}", shot.camera, shot.emotion));
    let color = scene_color(shot.scene);
    let fontsize: i32 = if width < height { 36 } else { 44 };
    let mut filters = vec![format!(
        "drawtext=fontfile='{font}':text='{camera}':fontcolor=0xD1FE17:fontsize=26:x=(w-text_w)/2:y=h*0.16"
    )];
    for (index, line) in title_lines.iter().enumerate() {
        let text = escape_drawtext(line);
        let y = format!("(h/2)-80+{}", (index as i32) * (fontsize + 10));
        filters.push(format!(
            "drawtext=fontfile='{font}':text='{text}':fontcolor=white:fontsize={fontsize}:x=(w-text_w)/2:y={y}:box=1:boxcolor=black@0.35:boxborderw=12"
        ));
    }
    let dialogue_top = 40 + (title_lines.len() as i32) * (fontsize + 10);
    for (index, line) in dialogue_lines.iter().enumerate() {
        let text = escape_drawtext(line);
        let y = format!("(h/2)+{}+{}", dialogue_top, index * 38);
        filters.push(format!(
            "drawtext=fontfile='{font}':text='{text}':fontcolor=0xF3D7A1:fontsize=26:x=(w-text_w)/2:y={y}"
        ));
    }
    filters.push(format!(
        "fade=t=in:st=0:d=0.35,fade=t=out:st={}:d=0.35",
        (shot.duration_seconds as f32 - 0.4).max(0.4)
    ));
    let filter = filters.join(",");
    run_ffmpeg(
        ffmpeg,
        &[
            "-y",
            "-f",
            "lavfi",
            "-i",
            &format!(
                "color=c={color}:s={width}x{height}:d={}",
                shot.duration_seconds
            ),
            "-vf",
            &filter,
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            output.to_str().unwrap(),
        ],
        &format!("shot render {}", shot.id),
    )
    .await
}

pub async fn write_silence(ffmpeg: &str, output: &Path, seconds: i32) -> anyhow::Result<()> {
    run_ffmpeg(
        ffmpeg,
        &[
            "-y",
            "-f",
            "lavfi",
            "-i",
            "anullsrc=r=44100:cl=mono",
            "-t",
            &seconds.to_string(),
            output.to_str().unwrap(),
        ],
        "silence",
    )
    .await
}

pub async fn ensure_wav(ffmpeg: &str, input: &Path, output: &Path) -> anyhow::Result<()> {
    if input == output && looks_like_wav(input) {
        return Ok(());
    }
    run_ffmpeg(
        ffmpeg,
        &[
            "-y",
            "-i",
            input.to_str().unwrap(),
            "-ac",
            "1",
            "-ar",
            "44100",
            output.to_str().unwrap(),
        ],
        "audio convert",
    )
    .await
}

pub async fn concat_and_mix(
    ffmpeg: &str,
    clips: &[std::path::PathBuf],
    voices: &[std::path::PathBuf],
    output: &Path,
    duration_seconds: i32,
    with_music: bool,
    music_file: Option<&Path>,
) -> anyhow::Result<()> {
    let list_path = output.with_extension("txt");
    let mut list = String::new();
    for clip in clips {
        list.push_str(&concat_list_entry(clip)?);
    }
    tokio::fs::write(&list_path, list).await?;

    let silent = output.with_extension("silent.mp4");
    run_ffmpeg(
        ffmpeg,
        &[
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            list_path.to_str().unwrap(),
            "-c",
            "copy",
            silent.to_str().unwrap(),
        ],
        "concat",
    )
    .await?;

    let voice_concat = output.with_extension("voice.wav");
    concat_wavs(ffmpeg, voices, &voice_concat).await?;

    if !with_music {
        return run_ffmpeg(
            ffmpeg,
            &[
                "-y",
                "-i",
                silent.to_str().unwrap(),
                "-i",
                voice_concat.to_str().unwrap(),
                "-map",
                "0:v",
                "-map",
                "1:a",
                "-c:v",
                "copy",
                "-c:a",
                "aac",
                "-shortest",
                output.to_str().unwrap(),
            ],
            "mix-voice",
        )
        .await;
    }

    if let Some(music_path) = music_file {
        let music_duration = duration_seconds.max(8);
        return run_ffmpeg(
            ffmpeg,
            &[
                "-y",
                "-i",
                silent.to_str().unwrap(),
                "-i",
                voice_concat.to_str().unwrap(),
                "-stream_loop",
                "-1",
                "-i",
                music_path.to_str().unwrap(),
                "-filter_complex",
                &format!(
                    "[1:a]volume=1.0[voice];[2:a]volume=0.22,atrim=0:{music_duration},asetpts=PTS-STARTPTS[music];[voice][music]amix=inputs=2:duration=first:dropout_transition=0[a]"
                ),
                "-map",
                "0:v",
                "-map",
                "[a]",
                "-c:v",
                "copy",
                "-c:a",
                "aac",
                "-shortest",
                output.to_str().unwrap(),
            ],
            "mix-custom-music",
        )
        .await;
    }

    let music_duration = duration_seconds.max(8);
    run_ffmpeg(
        ffmpeg,
        &[
            "-y",
            "-i",
            silent.to_str().unwrap(),
            "-i",
            voice_concat.to_str().unwrap(),
            "-f",
            "lavfi",
            "-i",
            &format!("sine=frequency=196:sample_rate=44100:duration={music_duration}"),
            "-f",
            "lavfi",
            "-i",
            &format!("sine=frequency=294:sample_rate=44100:duration={music_duration}"),
            "-filter_complex",
            "[1:a]volume=1.0[voice];[2:a]volume=0.06[m1];[3:a]volume=0.04[m2];[m1][m2]amix=inputs=2:duration=first[music];[voice][music]amix=inputs=2:duration=first[a]",
            "-map",
            "0:v",
            "-map",
            "[a]",
            "-c:v",
            "copy",
            "-c:a",
            "aac",
            "-shortest",
            output.to_str().unwrap(),
        ],
        "mix",
    )
    .await
}

async fn concat_wavs(
    ffmpeg: &str,
    voices: &[std::path::PathBuf],
    output: &Path,
) -> anyhow::Result<()> {
    let list_path = output.with_extension("wav.txt");
    let mut list = String::new();
    for voice in voices {
        list.push_str(&concat_list_entry(voice)?);
    }
    tokio::fs::write(&list_path, list).await?;
    run_ffmpeg(
        ffmpeg,
        &[
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            list_path.to_str().unwrap(),
            "-c",
            "pcm_s16le",
            output.to_str().unwrap(),
        ],
        "voice concat",
    )
    .await
}

pub async fn run_ffmpeg(ffmpeg: &str, args: &[&str], label: &str) -> anyhow::Result<()> {
    let mut child = Command::new(ffmpeg)
        .args(["-protocol_whitelist", "file"])
        .args(args)
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .spawn()?;
    let mut stderr = child.stderr.take();
    let stderr_task = tokio::spawn(async move {
        let mut buf = Vec::new();
        if let Some(mut pipe) = stderr.take() {
            let _ = pipe.read_to_end(&mut buf).await;
        }
        buf
    });
    let status = match tokio::time::timeout(FFMPEG_TIMEOUT, child.wait()).await {
        Ok(status) => status?,
        Err(_) => {
            let _ = child.kill().await;
            let _ = child.wait().await;
            anyhow::bail!("ffmpeg {label} timed out");
        }
    };
    let stderr = stderr_task.await.unwrap_or_default();
    if !status.success() {
        anyhow::bail!(
            "ffmpeg {label} failed: {}",
            String::from_utf8_lossy(&stderr)
        );
    }
    Ok(())
}

fn looks_like_wav(path: &Path) -> bool {
    std::fs::read(path)
        .ok()
        .map(|bytes| bytes.starts_with(b"RIFF"))
        .unwrap_or(false)
}

fn scene_color(scene: i32) -> &'static str {
    match scene {
        1 => "0x1A120C",
        2 => "0x141820",
        _ => "0x10160F",
    }
}

pub fn wrap_lines(input: &str, width: usize) -> Vec<String> {
    let mut lines = Vec::new();
    let mut current = String::new();
    for word in input.split_whitespace() {
        if current.is_empty() {
            current.push_str(word);
        } else if current.chars().count() + 1 + word.chars().count() <= width {
            current.push(' ');
            current.push_str(word);
        } else {
            lines.push(current);
            current = word.to_string();
        }
        if lines.len() == 4 {
            break;
        }
    }
    if !current.is_empty() && lines.len() < 4 {
        lines.push(current);
    }
    if lines.is_empty() {
        lines.push(String::new());
    }
    lines
}

fn concat_list_entry(path: &Path) -> anyhow::Result<String> {
    let absolute = std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let text = absolute.to_string_lossy().replace('\\', "/");
    if text.contains(['\'', '"', '\n', '\r']) {
        anyhow::bail!("Chemin concat invalide.");
    }
    Ok(format!("file '{text}'\n"))
}

pub fn escape_drawtext(input: &str) -> String {
    input
        .chars()
        .filter(|ch| {
            !matches!(
                ch,
                '\n' | '\r' | ',' | ';' | '[' | ']' | '\'' | '"' | '=' | '%'
            )
        })
        .take(140)
        .collect::<String>()
        .replace('\\', "\\\\")
        .replace(':', "\\:")
}
