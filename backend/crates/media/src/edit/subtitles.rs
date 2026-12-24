use super::timeline_math::clip_timeline_duration;
use super::types::{
    default_color, default_font, default_outline, default_position, SubtitleStyle, TimelineExport,
};
use std::path::Path;

pub(crate) async fn write_ass(
    path: &Path,
    timeline: &TimelineExport,
    width: i32,
    height: i32,
) -> anyhow::Result<bool> {
    let mut events = String::new();
    let mut style = SubtitleStyle {
        font: default_font(),
        size: if height > width { 48 } else { 42 },
        color: default_color(),
        outline: default_outline(),
        background: None,
        position: default_position(),
    };
    let mut count = 0;
    for track in &timeline.tracks {
        if track.kind != "subtitle" || track.hidden {
            continue;
        }
        for clip in &track.clips {
            let text = strip_controls(&clip.text.clone().unwrap_or_default());
            if text.trim().is_empty() {
                continue;
            }
            if let Some(custom) = &clip.style {
                style = custom.clone();
                style.font = allowed_font(&style.font);
            }
            let start = clip.start.max(0.0);
            let end = start + clip_timeline_duration(clip);
            events.push_str(&format!(
                "Dialogue: 0,{},{},Default,,0,0,0,,{}\n",
                ass_time(start),
                ass_time(end),
                escape_ass(&text)
            ));
            count += 1;
        }
    }
    if count == 0 {
        return Ok(false);
    }
    let alignment = match style.position.as_str() {
        "top" => 8,
        "center" => 5,
        _ => 2,
    };
    let primary = ass_color(&style.color, "00");
    let outline = ass_color(&style.outline, "00");
    let (border_style, back) =
        if let Some(background) = style.background.as_deref().filter(|v| !v.is_empty()) {
            (3, ass_color(background, "80"))
        } else {
            (1, ass_color("#000000", "80"))
        };
    let body = format!(
        "[Script Info]\nScriptType: v4.00+\nPlayResX: {width}\nPlayResY: {height}\nWrapStyle: 0\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,{font},{size},{primary},&H000000FF,{outline},{back},0,0,0,0,100,100,0,0,{border_style},3,0,{alignment},40,40,70,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n{events}",
        font = allowed_font(&style.font),
        size = style.size.clamp(16, 96),
    );
    tokio::fs::write(path, body).await?;
    Ok(true)
}

fn ass_time(seconds: f64) -> String {
    let total_cs = (seconds.max(0.0) * 100.0).round() as u64;
    let hours = total_cs / 360_000;
    let minutes = (total_cs % 360_000) / 6_000;
    let secs = (total_cs % 6_000) / 100;
    let cs = total_cs % 100;
    format!("{hours}:{minutes:02}:{secs:02}.{cs:02}")
}

fn allowed_font(input: &str) -> String {
    let cleaned = strip_controls(input);
    match cleaned.as_str() {
        "Arial" | "Georgia" | "Verdana" | "Impact" => cleaned,
        _ => default_font(),
    }
}

fn strip_controls(input: &str) -> String {
    input.chars().filter(|ch| !ch.is_control()).collect()
}

fn escape_ass(input: &str) -> String {
    strip_controls(input)
        .replace('\\', "\\\\")
        .replace('{', "\\{")
        .replace('}', "\\}")
}

fn ass_color(hex: &str, alpha: &str) -> String {
    let clean = hex.trim().trim_start_matches('#');
    let (r, g, b) = if clean.len() >= 6 {
        (
            u8::from_str_radix(&clean[0..2], 16).unwrap_or(255),
            u8::from_str_radix(&clean[2..4], 16).unwrap_or(255),
            u8::from_str_radix(&clean[4..6], 16).unwrap_or(255),
        )
    } else {
        (255, 255, 255)
    };
    format!("&H{alpha}{b:02X}{g:02X}{r:02X}")
}
