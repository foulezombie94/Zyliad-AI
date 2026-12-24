use serde::{Deserialize, Serialize};

use crate::director::ProductionBrief;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VisualDirection {
    pub lighting: String,
    pub palette: String,
    pub composition: String,
    pub camera_language: String,
    pub depth_of_field: String,
    pub cinematic_style: String,
    pub sets: String,
    pub atmosphere: String,
}

pub fn direct_visuals(brief: &ProductionBrief) -> VisualDirection {
    VisualDirection {
        lighting: if brief.genre == "thriller" {
            "clair-obscur, sources pratiques, ombres longues".into()
        } else {
            "lumière chaude latérale, contre-jour doux".into()
        },
        palette: "ambre, encre, ivoire, accent lime discret".into(),
        composition: "règle des tiers, sujet lisible, avant-plan présent".into(),
        camera_language: "plans larges d'établissement, gros plans d'émotion, mouvements lents"
            .into(),
        depth_of_field: "faible sur les gros plans, plus large sur les plans d'ensemble".into(),
        cinematic_style: brief.visual_style.clone(),
        sets: "décors concrets, textures réelles, peu d'éléments inutiles".into(),
        atmosphere: brief.atmosphere.clone(),
    }
}
