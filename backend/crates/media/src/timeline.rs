use serde_json::{json, Value};
use zyliad_story::{Shot, Storyboard};

use crate::ffmpeg::dimensions_for;

pub fn timeline_from_storyboard(
    board: &Storyboard,
    format: &str,
    with_music: bool,
    with_subtitles: bool,
) -> Value {
    let (width, height) = dimensions_for(format);
    let mut cursor = 0.0;
    let video_clips: Vec<Value> = board
        .shots
        .iter()
        .map(|shot| {
            let clip = clip_from_shot(shot, cursor);
            cursor += shot.duration_seconds as f64;
            clip
        })
        .collect();

    json!({
        "width": width,
        "height": height,
        "fps": 30,
        "duration_seconds": cursor,
        "tracks": [
            { "type": "video", "clips": video_clips },
            {
                "type": "voice",
                "clips": board.shots.iter().map(|shot| json!({
                    "shot_id": shot.id,
                    "speaker": shot.speaker,
                    "dialogue": shot.dialogue,
                    "audio_mode": shot.audio_mode,
                    "duration_seconds": shot.duration_seconds
                })).collect::<Vec<_>>()
            },
            {
                "type": "music",
                "clips": if with_music {
                    vec![json!({ "role": "bed", "gain": 0.08 })]
                } else {
                    Vec::<Value>::new()
                }
            },
            {
                "type": "subtitles",
                "clips": if with_subtitles {
                    board.shots.iter().map(|shot| json!({
                        "shot_id": shot.id,
                        "text": shot.dialogue
                    })).collect::<Vec<_>>()
                } else {
                    Vec::new()
                }
            }
        ]
    })
}

fn clip_from_shot(shot: &Shot, start: f64) -> Value {
    json!({
        "shot_id": shot.id,
        "start": start,
        "duration_seconds": shot.duration_seconds,
        "action": shot.action,
        "dialogue": shot.dialogue,
        "camera": shot.camera,
        "audio_mode": shot.audio_mode
    })
}
