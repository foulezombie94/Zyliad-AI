use serde_json::{json, Value};

use crate::storyboard::Storyboard;
use crate::visual::VisualDirection;

pub fn production_plan(board: &Storyboard, visual: &VisualDirection, format: &str) -> Value {
    let lipsync_shots: Vec<String> = board
        .shots
        .iter()
        .filter(|shot| shot.audio_mode == "lipsync")
        .map(|shot| shot.id.clone())
        .collect();

    json!({
        "shots": board.shots.len(),
        "format": format,
        "estimated_credits": 24,
        "parallelism": 2,
        "audio_mode": if lipsync_shots.is_empty() { "voice-over" } else { "mixed" },
        "lipsync_shots": lipsync_shots,
        "order": board.shots.iter().map(|s| s.id.clone()).collect::<Vec<_>>(),
        "dependencies": board.shots.iter().map(|shot| {
            json!({
                "shot_id": shot.id,
                "needs": shot.assets_needed,
                "after": if shot.index > 1 { Some(format!("shot_{:02}", shot.index - 1)) } else { None }
            })
        }).collect::<Vec<_>>(),
        "visual": visual,
        "providers": {
            "llm": "configured-or-local",
            "image": "local-or-configured",
            "video": "local-or-configured",
            "tts": "windows-or-elevenlabs",
            "lipsync": "local-align"
        }
    })
}
