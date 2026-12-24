use serde::{Deserialize, Serialize};

use crate::characters::{continuity_line, CharacterRef};
use crate::visual::VisualDirection;
use crate::Story;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Shot {
    pub id: String,
    pub scene: i32,
    pub index: i32,
    pub duration_seconds: i32,
    pub action: String,
    pub dialogue: String,
    pub camera: String,
    pub emotion: String,
    pub setting: String,
    #[serde(default)]
    pub characters: Vec<String>,
    #[serde(default)]
    pub visual_refs: Vec<String>,
    #[serde(default)]
    pub continuity: String,
    #[serde(default)]
    pub assets_needed: Vec<String>,
    #[serde(default = "default_audio_mode")]
    pub audio_mode: String,
    #[serde(default)]
    pub speaker: Option<String>,
}

fn default_audio_mode() -> String {
    "voice_over".into()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Storyboard {
    pub shots: Vec<Shot>,
}

pub fn storyboard_from_story(
    story: &Story,
    character: &CharacterRef,
    visual: &VisualDirection,
) -> Storyboard {
    let beats: Vec<(i32, i32, String, &str, &str, &str)> = vec![
        (
            1,
            1,
            story.hook.clone(),
            "plan large d'ouverture",
            "émerveillement",
            "voice_over",
        ),
        (
            1,
            2,
            story.beginning.clone(),
            "travelling avant",
            "curiosité",
            "voice_over",
        ),
        (
            2,
            3,
            story.conflict.clone(),
            "contre-plongée",
            "tension",
            "voice_over",
        ),
        (
            2,
            4,
            "Le personnage hésite, puis avance.".into(),
            "gros plan",
            "doute",
            "lipsync",
        ),
        (
            3,
            5,
            story.climax.clone(),
            "caméra à l'épaule",
            "courage",
            "lipsync",
        ),
        (
            3,
            6,
            story.resolution.clone(),
            "plan large final",
            "apaisement",
            "voice_over",
        ),
    ];

    Storyboard {
        shots: beats
            .into_iter()
            .map(|(scene, index, action, camera, emotion, audio_mode)| {
                let dialogue = if audio_mode == "voice_over" {
                    if index == 1 {
                        story.hook.clone()
                    } else if index == 6 {
                        story.resolution.clone()
                    } else {
                        action.clone()
                    }
                } else {
                    format!("{} : je continue.", character.name)
                };
                Shot {
                    id: format!("shot_{index:02}"),
                    scene,
                    index,
                    duration_seconds: 5,
                    action,
                    dialogue,
                    camera: camera.into(),
                    emotion: emotion.into(),
                    setting: format!("{}, {}", visual.sets, visual.lighting),
                    characters: vec![character.name.clone()],
                    visual_refs: vec![character.appearance.clone(), visual.palette.clone()],
                    continuity: continuity_line(character),
                    assets_needed: vec!["video".into(), "voice".into()],
                    audio_mode: audio_mode.into(),
                    speaker: Some(if audio_mode == "voice_over" {
                        "narrateur".into()
                    } else {
                        character.name.clone()
                    }),
                }
            })
            .collect(),
    }
}
