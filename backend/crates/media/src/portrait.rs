use std::path::Path;

use crate::ffmpeg::{escape_drawtext, run_ffmpeg, wrap_lines};

pub fn theme_color(theme: &str) -> &'static str {
    match theme {
        "fruit" => "0x3A1C12",
        "anime" => "0x1B1430",
        "horror" => "0x120E12",
        "clay" => "0x2A2118",
        "animals" => "0x1A2416",
        "objects" => "0x1A1C22",
        "micro-drama" => "0x241018",
        "pov" => "0x101820",
        "vlog" => "0x1C1810",
        "explainer" => "0x102018",
        _ => "0x141618",
    }
}

pub async fn render_description_portrait(
    ffmpeg: &str,
    output: &Path,
    name: &str,
    description: &str,
    theme: &str,
    theme_image: Option<&Path>,
) -> anyhow::Result<()> {
    let font = r"C\:/Windows/Fonts/georgia.ttf";
    let title = escape_drawtext(name);
    let lines = wrap_lines(description, 26);
    let mut filters = vec![
        "scale=1080:1440:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1440".to_string(),
        "eq=brightness=-0.08:saturation=1.05".to_string(),
        format!(
            "drawtext=fontfile='{font}':text='{title}':fontcolor=white:fontsize=56:x=(w-text_w)/2:y=h*0.74:box=1:boxcolor=black@0.35:boxborderw=16"
        ),
    ];
    for (index, line) in lines.iter().enumerate() {
        let text = escape_drawtext(line);
        let y = 1160 + (index as i32) * 42;
        filters.push(format!(
            "drawtext=fontfile='{font}':text='{text}':fontcolor=0xD1FE17:fontsize=28:x=(w-text_w)/2:y={y}"
        ));
    }

    if let Some(theme_image) = theme_image.filter(|path| path.exists()) {
        return run_ffmpeg(
            ffmpeg,
            &[
                "-y",
                "-i",
                theme_image.to_str().unwrap(),
                "-vf",
                &filters.join(","),
                "-frames:v",
                "1",
                "-q:v",
                "2",
                output.to_str().unwrap(),
            ],
            "character portrait",
        )
        .await;
    }

    let color = theme_color(theme);
    let initial = escape_drawtext(
        &name
            .chars()
            .next()
            .unwrap_or('Z')
            .to_uppercase()
            .to_string(),
    );
    filters.push(format!(
        "drawtext=fontfile='{font}':text='{initial}':fontcolor=white:fontsize=220:x=(w-text_w)/2:y=h*0.28"
    ));
    run_ffmpeg(
        ffmpeg,
        &[
            "-y",
            "-f",
            "lavfi",
            "-i",
            &format!("color=c={color}:s=1080x1440:d=1"),
            "-vf",
            &filters.join(","),
            "-frames:v",
            "1",
            output.to_str().unwrap(),
        ],
        "character portrait",
    )
    .await
}

pub async fn normalize_reference_portrait(
    ffmpeg: &str,
    input: &Path,
    output: &Path,
) -> anyhow::Result<()> {
    run_ffmpeg(
        ffmpeg,
        &[
            "-y",
            "-i",
            input.to_str().unwrap(),
            "-vf",
            "scale=1080:1440:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1440",
            "-frames:v",
            "1",
            "-q:v",
            "2",
            output.to_str().unwrap(),
        ],
        "character reference",
    )
    .await
}
