use serde::{Deserialize, Serialize};

use crate::Story;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoryReview {
    pub passed: bool,
    pub notes: Vec<String>,
}

pub fn review_story(story: &Story) -> StoryReview {
    let mut notes = Vec::new();
    if story.hook.trim().len() < 12 {
        notes.push("Le hook est trop faible pour ouvrir un film de 30 secondes.".into());
    }
    if story.conflict.trim().len() < 12 {
        notes.push("Le conflit n'est pas assez clair.".into());
    }
    if story.climax.trim().len() < 12 {
        notes.push("Le climax manque de décision.".into());
    }
    if story.resolution.trim().len() < 12 {
        notes.push("La conclusion doit fermer l'histoire.".into());
    }
    if story.beginning == story.resolution {
        notes.push("Le début et la fin sont trop proches : l'arc ne progresse pas.".into());
    }
    StoryReview {
        passed: notes.is_empty(),
        notes,
    }
}

pub fn repair_story(mut story: Story, prompt: &str) -> Story {
    if story.hook.trim().len() < 12 {
        story.hook = format!("Tout bascule dès la première image : {prompt}");
    }
    if story.conflict.trim().len() < 12 {
        story.conflict = "Un obstacle concret menace ce qui compte le plus.".into();
    }
    if story.climax.trim().len() < 12 {
        story.climax = "Le personnage choisit d'agir malgré la peur.".into();
    }
    if story.resolution.trim().len() < 12 {
        story.resolution = "L'histoire se referme sur une image claire et apaisée.".into();
    }
    story
}
