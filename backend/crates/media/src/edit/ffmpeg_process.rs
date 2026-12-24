use std::path::Path;
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};
use tokio::process::Command;
use tokio::sync::Mutex;

const FFPROBE_TIMEOUT: Duration = Duration::from_secs(15);

pub(crate) async fn pick_encoder(ffmpeg: &str) -> String {
    static CACHED: Mutex<Option<String>> = Mutex::const_new(None);
    {
        let guard = CACHED.lock().await;
        if let Some(value) = guard.as_ref() {
            return value.clone();
        }
    }
    let chosen = detect_encoder(ffmpeg).await;
    let mut guard = CACHED.lock().await;
    *guard = Some(chosen.clone());
    chosen
}

async fn detect_encoder(ffmpeg: &str) -> String {
    let output = Command::new(ffmpeg)
        .args(["-hide_banner", "-encoders"])
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .output()
        .await;
    let Ok(output) = output else {
        return "libx264".into();
    };
    let text = String::from_utf8_lossy(&output.stdout);
    for candidate in ["h264_nvenc", "h264_qsv", "h264_amf"] {
        if text.contains(candidate) && encoder_works(ffmpeg, candidate).await {
            tracing::info!("editor export using hardware encoder {candidate}");
            return candidate.into();
        }
    }
    "libx264".into()
}

pub(crate) async fn probe_has_audio(ffmpeg: &str, path: &Path) -> bool {
    let ffprobe = if let Some(stripped) = ffmpeg.strip_suffix("ffmpeg.exe") {
        format!("{stripped}ffprobe.exe")
    } else if let Some(stripped) = ffmpeg.strip_suffix("ffmpeg") {
        format!("{stripped}ffprobe")
    } else {
        "ffprobe".into()
    };
    let mut child = match Command::new(ffprobe)
        .args([
            "-protocol_whitelist",
            "file",
            "-v",
            "error",
            "-select_streams",
            "a:0",
            "-show_entries",
            "stream=codec_type",
            "-of",
            "csv=p=0",
            path.to_str().unwrap_or_default(),
        ])
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn()
    {
        Ok(child) => child,
        Err(_) => return false,
    };
    let mut stdout = child.stdout.take();
    let stdout_task = tokio::spawn(async move {
        let mut buf = Vec::new();
        if let Some(mut pipe) = stdout.take() {
            let _ = pipe.read_to_end(&mut buf).await;
        }
        buf
    });
    let status = match tokio::time::timeout(FFPROBE_TIMEOUT, child.wait()).await {
        Ok(Ok(status)) => status,
        Ok(Err(_)) => return false,
        Err(_) => {
            let _ = child.kill().await;
            let _ = child.wait().await;
            return false;
        }
    };
    if !status.success() {
        return false;
    }
    let stdout = stdout_task.await.unwrap_or_default();
    String::from_utf8_lossy(&stdout).contains("audio")
}

async fn encoder_works(ffmpeg: &str, encoder: &str) -> bool {
    let output = Command::new(ffmpeg)
        .args([
            "-hide_banner",
            "-f",
            "lavfi",
            "-i",
            "color=c=black:s=128x128:d=0.2",
            "-c:v",
            encoder,
            "-f",
            "null",
            "-",
        ])
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .await;
    matches!(output, Ok(status) if status.success())
}

pub(crate) async fn run_ffmpeg_progress(
    ffmpeg: &str,
    args: &[String],
    duration: f64,
    cancel: Arc<AtomicBool>,
    on_progress: Arc<dyn Fn(f32, f64) + Send + Sync>,
) -> anyhow::Result<()> {
    let started = Instant::now();
    let mut child = Command::new(ffmpeg)
        .args(["-protocol_whitelist", "file"])
        .args(args)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .spawn()?;
    let stdout = child.stdout.take();
    let stderr = child.stderr.take();
    let stderr_buf = Arc::new(Mutex::new(String::new()));
    if let Some(stderr) = stderr {
        let stderr_buf = stderr_buf.clone();
        tokio::spawn(async move {
            let mut reader = BufReader::new(stderr).lines();
            while let Ok(Some(line)) = reader.next_line().await {
                let mut buf = stderr_buf.lock().await;
                if buf.len() < 8000 {
                    buf.push_str(&line);
                    buf.push('\n');
                }
            }
        });
    }
    if let Some(stdout) = stdout {
        let mut reader = BufReader::new(stdout).lines();
        loop {
            if cancel.load(Ordering::Relaxed) {
                kill_ffmpeg_tree(&mut child).await;
                anyhow::bail!("Export annulé.");
            }
            if started.elapsed().as_secs() > 600 {
                kill_ffmpeg_tree(&mut child).await;
                anyhow::bail!("Export interrompu: délai dépassé.");
            }
            match tokio::time::timeout(std::time::Duration::from_millis(250), reader.next_line())
                .await
            {
                Ok(Ok(Some(line))) => {
                    if let Some(value) = line.strip_prefix("out_time_us=") {
                        if let Ok(us) = value.parse::<f64>() {
                            let seconds = (us / 1_000_000.0).max(0.0);
                            let ratio = if duration > 0.0 {
                                (seconds / duration).clamp(0.0, 0.99) as f32
                            } else {
                                0.0
                            };
                            on_progress(0.05 + ratio * 0.94, seconds);
                        }
                    } else if let Some(value) = line.strip_prefix("out_time_ms=") {
                        if let Ok(us) = value.parse::<f64>() {
                            let seconds = (us / 1_000_000.0).max(0.0);
                            let ratio = if duration > 0.0 {
                                (seconds / duration).clamp(0.0, 0.99) as f32
                            } else {
                                0.0
                            };
                            on_progress(0.05 + ratio * 0.94, seconds);
                        }
                    }
                }
                Ok(Ok(None)) => break,
                Ok(Err(_)) => break,
                Err(_) => continue,
            }
        }
    } else {
        loop {
            if cancel.load(Ordering::Relaxed) {
                kill_ffmpeg_tree(&mut child).await;
                anyhow::bail!("Export annulé.");
            }
            match tokio::time::timeout(std::time::Duration::from_millis(250), child.wait()).await {
                Ok(status) => {
                    let status = status?;
                    if !status.success() {
                        let err = stderr_buf.lock().await.clone();
                        tracing::error!("ffmpeg export failed: {err}");
                        anyhow::bail!("Export impossible.");
                    }
                    return Ok(());
                }
                Err(_) => continue,
            }
        }
    }
    let status = child.wait().await?;
    if cancel.load(Ordering::Relaxed) {
        anyhow::bail!("Export annulé.");
    }
    if !status.success() {
        let err = stderr_buf.lock().await.clone();
        tracing::error!("ffmpeg export failed: {err}");
        anyhow::bail!("Export impossible.");
    }
    Ok(())
}

async fn kill_ffmpeg_tree(child: &mut tokio::process::Child) {
    if let Some(pid) = child.id() {
        #[cfg(windows)]
        {
            let _ = Command::new("taskkill")
                .args(["/PID", &pid.to_string(), "/T", "/F"])
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status()
                .await;
        }
        #[cfg(not(windows))]
        {
            let _ = Command::new("kill")
                .args(["-TERM", &format!("-{pid}")])
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status()
                .await;
        }
    }
    let _ = child.kill().await;
    let _ = child.wait().await;
}
