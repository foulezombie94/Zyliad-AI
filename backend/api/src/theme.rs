pub fn apply_theme(prompt: &str, theme: Option<&str>) -> String {
    let suffix = theme_suffix(theme);
    if prompt.contains("Univers visuel :") {
        prompt.to_string()
    } else {
        format!("{prompt}\n{suffix}")
    }
}

pub fn theme_suffix(theme: Option<&str>) -> &'static str {
    match theme.unwrap_or("realistic") {
        "fruit" => "Univers visuel : AI Fruit Drama. Fruits anthropomorphes, disputes, romances, personnalités marquées, mini-série.",
        "anime" => "Univers visuel : Anime AI. Personnages anime, combats, transformations, fantasy, histoires en épisodes.",
        "horror" => "Univers visuel : AI Horror. Histoires effrayantes, créatures, suspense, paranormal, retournements.",
        "clay" => "Univers visuel : Claymation. Personnages en pâte à modeler, animation stop-motion, décors miniatures.",
        "animals" => "Univers visuel : AI Animals. Animaux qui parlent, aventures, rôles humains, histoires.",
        "objects" => "Univers visuel : AI Object Characters. Objets du quotidien personnifiés : téléphones, aliments, meubles, accessoires.",
        "micro-drama" => "Univers visuel : Micro-Drama. Épisodes courts, cliffhangers, relations intenses, rythme TikTok.",
        "pov" => "Univers visuel : POV & What If. Point de vue immersif, scénarios alternatifs, caméra subjective.",
        "vlog" => "Univers visuel : AI Vlog & Characters. Personnages qui vloguent, parlent caméra, journée vécue.",
        "explainer" => "Univers visuel : Educational & Explainer. Explications claires, visuels pédagogiques, narration simple.",
        _ => "Univers visuel : AI Realistic. Personnages photoréalistes, mini-films, scènes cinématographiques, drames humains.",
    }
}
