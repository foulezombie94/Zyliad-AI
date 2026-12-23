use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProductionBrief {
    pub genre: String,
    pub tone: String,
    pub audience: String,
    pub visual_style: String,
    pub duration_seconds: i32,
    pub format: String,
    pub emotional_arc: String,
    pub ending_type: String,
    pub atmosphere: String,
    pub objective: String,
}

pub fn direct(prompt: &str, format: &str, duration_seconds: i32) -> ProductionBrief {
    direct_with_theme(prompt, format, duration_seconds, None)
}

pub fn direct_with_theme(
    prompt: &str,
    format: &str,
    duration_seconds: i32,
    theme: Option<&str>,
) -> ProductionBrief {
    let lowered = prompt.to_lowercase();
    let genre = if contains_any(&lowered, &["horreur", "horror", "peur", "nuit"]) {
        "thriller"
    } else if contains_any(&lowered, &["amour", "romance", "love"]) {
        "romance"
    } else if contains_any(&lowered, &["espace", "space", "robot", "futur"]) {
        "science-fiction"
    } else if contains_any(&lowered, &["drôle", "humour", "comedy", "comédie"]) {
        "comédie"
    } else {
        "conte cinématographique"
    };

    let tone = if genre == "thriller" {
        "tendu et nocturne"
    } else if genre == "romance" {
        "intime et lumineux"
    } else if genre == "comédie" {
        "léger et rythmé"
    } else {
        "merveilleux et tendu"
    };

    ProductionBrief {
        genre: genre.into(),
        tone: tone.into(),
        audience: "grand public, formats courts".into(),
        visual_style: visual_style(theme, &lowered).into(),
        duration_seconds,
        format: format.to_string(),
        emotional_arc: "curiosité → tension → choix → apaisement".into(),
        ending_type: "résolution claire".into(),
        atmosphere: tone.into(),
        objective: prompt.chars().take(180).collect(),
    }
}

fn visual_style(theme: Option<&str>, prompt: &str) -> &'static str {
    match theme.unwrap_or("") {
        "fruit" => "fruits anthropomorphes, couleurs saturées, mini-série TikTok",
        "anime" => "anime, traits nets, lumière stylisée, fantasy",
        "horror" => "horreur cinématographique, ombres profondes, suspense",
        "clay" => "claymation, stop-motion, décors miniatures",
        "animals" => "animaux anthropomorphes, aventure, rôles humains",
        "objects" => "objets personnifiés, textures réelles, humour visuel",
        "realistic" => "photoréaliste, mini-film, drame humain, lumière cinéma",
        "micro-drama" => "micro-drama vertical, cliffhangers, relations intenses",
        "pov" => "caméra subjective, point de vue immersif, scénario alternatif",
        "vlog" => "vlog personnage, regard caméra, journée vécue",
        "explainer" => "explainer pédagogique, visuels clairs, narration simple",
        _ if contains_any(prompt, &["fruit drama", "fruits anthropomorphes"]) => {
            "fruits anthropomorphes, couleurs saturées, mini-série TikTok"
        }
        _ if contains_any(prompt, &["anime ai", "personnages anime"]) => {
            "anime, traits nets, lumière stylisée, fantasy"
        }
        _ if contains_any(prompt, &["ai horror", "histoires effrayantes"]) => {
            "horreur cinématographique, ombres profondes, suspense"
        }
        _ if contains_any(prompt, &["claymation", "pâte à modeler"]) => {
            "claymation, stop-motion, décors miniatures"
        }
        _ if contains_any(prompt, &["ai animals", "animaux qui parlent"]) => {
            "animaux anthropomorphes, aventure, rôles humains"
        }
        _ if contains_any(prompt, &["object characters", "objets du quotidien"]) => {
            "objets personnifiés, textures réelles, humour visuel"
        }
        _ if contains_any(prompt, &["ai realistic", "photoréalistes"]) => {
            "photoréaliste, mini-film, drame humain, lumière cinéma"
        }
        _ if contains_any(prompt, &["micro-drama", "cliffhangers"]) => {
            "micro-drama vertical, cliffhangers, relations intenses"
        }
        _ if contains_any(prompt, &["pov & what if", "caméra subjective"]) => {
            "caméra subjective, point de vue immersif, scénario alternatif"
        }
        _ if contains_any(prompt, &["ai vlog", "parlent caméra"]) => {
            "vlog personnage, regard caméra, journée vécue"
        }
        _ if contains_any(prompt, &["educational & explainer", "visuels pédagogiques"]) => {
            "explainer pédagogique, visuels clairs, narration simple"
        }
        _ => "cinéma contemporain, contraste profond, lumière motivée",
    }
}

pub fn split_theme_prompt(prompt: &str) -> (String, Option<&'static str>) {
    let Some((user, rest)) = prompt.split_once("\nUnivers visuel :") else {
        return (prompt.to_string(), None);
    };
    let lowered = rest.to_lowercase();
    let theme = if lowered.contains("fruit") {
        "fruit"
    } else if lowered.contains("anime") {
        "anime"
    } else if lowered.contains("horror") || lowered.contains("horreur") {
        "horror"
    } else if lowered.contains("clay") || lowered.contains("pâte") {
        "clay"
    } else if lowered.contains("animal") {
        "animals"
    } else if lowered.contains("object") || lowered.contains("objet") {
        "objects"
    } else if lowered.contains("micro-drama") {
        "micro-drama"
    } else if lowered.contains("pov") || lowered.contains("what if") {
        "pov"
    } else if lowered.contains("vlog") {
        "vlog"
    } else if lowered.contains("explainer") || lowered.contains("educational") {
        "explainer"
    } else {
        "realistic"
    };
    (user.trim().to_string(), Some(theme))
}

pub fn split_series_context(prompt: &str) -> (String, Option<String>) {
    let Some((head, rest)) = prompt.split_once("\nContexte série :") else {
        return (prompt.to_string(), None);
    };
    (head.trim().to_string(), Some(rest.trim().to_string()))
}

fn contains_any(haystack: &str, needles: &[&str]) -> bool {
    needles.iter().any(|needle| haystack.contains(needle))
}
