use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CharacterRef {
    pub name: String,
    pub role: String,
    pub personality: String,
    pub appearance: String,
    pub wardrobe: String,
    pub voice: String,
}

impl CharacterRef {
    pub fn protagonist(name: impl Into<String>, appearance: impl Into<String>) -> Self {
        Self {
            name: name.into(),
            role: "protagoniste".into(),
            personality: "déterminé, sensible, refuse d'abandonner".into(),
            appearance: appearance.into(),
            wardrobe: "manteau sombre, détails ambrés".into(),
            voice: "voix claire, posée, légèrement grave".into(),
        }
    }
}

pub fn continuity_line(character: &CharacterRef) -> String {
    format!(
        "{} reste identique d'un plan à l'autre : {}, {}, voix {}.",
        character.name, character.appearance, character.wardrobe, character.voice
    )
}
