pub mod characters;
pub mod director;
pub mod planner;
pub mod quality;
pub mod storyboard;
pub mod visual;

use serde::{Deserialize, Serialize};
use zyliad_core::moderation::{validate_internal_prompt, validate_prompt};
use zyliad_providers::llm::{LlmProvider, LlmRequest};

pub use characters::CharacterRef;
pub use director::{
    direct, direct_with_theme, split_series_context, split_theme_prompt, ProductionBrief,
};
pub use planner::production_plan;
pub use quality::{repair_story, review_story, StoryReview};
pub use storyboard::{storyboard_from_story, Shot, Storyboard};
pub use visual::{direct_visuals, VisualDirection};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Story {
    pub title: String,
    pub logline: String,
    pub genre: String,
    pub tone: String,
    pub hook: String,
    pub beginning: String,
    pub conflict: String,
    pub climax: String,
    pub resolution: String,
    pub narration: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoryPackage {
    pub brief: ProductionBrief,
    pub story: Story,
    pub review: StoryReview,
    pub characters: Vec<CharacterRef>,
    pub visual: VisualDirection,
    pub storyboard: Storyboard,
}

pub async fn build_story(
    prompt: &str,
    llm: &dyn LlmProvider,
) -> anyhow::Result<(Story, Storyboard, Vec<CharacterRef>)> {
    let package = build_package(prompt, "vertical", 30, llm).await?;
    Ok((package.story, package.storyboard, package.characters))
}

pub async fn build_package(
    prompt: &str,
    format: &str,
    duration_seconds: i32,
    llm: &dyn LlmProvider,
) -> anyhow::Result<StoryPackage> {
    build_package_with_theme(prompt, format, duration_seconds, llm, None).await
}

pub async fn build_package_with_theme(
    prompt: &str,
    format: &str,
    duration_seconds: i32,
    llm: &dyn LlmProvider,
    theme: Option<&str>,
) -> anyhow::Result<StoryPackage> {
    let (prompt, series_context) = split_series_context(prompt);
    let (prompt, detected) = split_theme_prompt(&prompt);
    let prompt = validate_prompt(&prompt).map_err(|e| anyhow::anyhow!(e.to_string()))?;
    let series_context = match series_context {
        Some(context) => {
            let context = context.trim();
            if context.is_empty() {
                None
            } else {
                Some(validate_prompt(context).map_err(|e| anyhow::anyhow!(e.to_string()))?)
            }
        }
        None => None,
    };
    let theme = theme.or(detected);
    let brief = direct_with_theme(&prompt, format, duration_seconds, theme);
    let visual = direct_visuals(&brief);

    let system = validate_internal_prompt(
        "Tu es le directeur narratif de Zyliad AI. Réponds uniquement en JSON avec title, logline, genre, tone, hook, beginning, conflict, climax, resolution, narration, character_name, character_appearance, character_personality.",
    )
    .map_err(|e| anyhow::anyhow!(e.to_string()))?;

    let mut story = None;
    let mut character = CharacterRef::protagonist(
        "Lina",
        "jeune héroïne au manteau sombre, regard déterminé, lumière ambrée",
    );

    if let Ok(value) = llm
        .complete_json(LlmRequest {
            system,
            prompt: format!(
                "Brief: genre={}, ton={}, durée={}s, format={}, style={}. Prompt utilisateur: {}. {}",
                brief.genre,
                brief.tone,
                brief.duration_seconds,
                brief.format,
                brief.visual_style,
                prompt,
                series_context
                    .as_deref()
                    .map(|context| format!("Contexte série à respecter: {context}"))
                    .unwrap_or_default()
            ),
        })
        .await
    {
        if let Ok(parsed) = serde_json::from_value::<Story>(value.clone()) {
            story = Some(parsed);
            character = CharacterRef {
                name: value["character_name"].as_str().unwrap_or("Lina").into(),
                role: "protagoniste".into(),
                personality: value["character_personality"]
                    .as_str()
                    .unwrap_or("déterminé")
                    .into(),
                appearance: value["character_appearance"]
                    .as_str()
                    .unwrap_or("silhouette cinématographique, lumière chaude")
                    .into(),
                wardrobe: "tenue cohérente sur tous les plans".into(),
                voice: "voix claire".into(),
            };
        }
    }

    let mut story = story.unwrap_or_else(|| local_story(&prompt, &brief, &character));
    let mut review = review_story(&story);
    if !review.passed {
        story = repair_story(story, &prompt);
        review = review_story(&story);
    }

    let board = storyboard_from_story(&story, &character, &visual);
    Ok(StoryPackage {
        brief,
        story,
        review,
        characters: vec![character],
        visual,
        storyboard: board,
    })
}

fn local_story(prompt: &str, brief: &ProductionBrief, character: &CharacterRef) -> Story {
    let title = prompt
        .split_whitespace()
        .take(6)
        .collect::<Vec<_>>()
        .join(" ");
    Story {
        title: if title.is_empty() {
            "Film Zyliad".into()
        } else {
            title
        },
        logline: prompt.to_string(),
        genre: brief.genre.clone(),
        tone: brief.tone.clone(),
        hook: format!("Tout commence par cette idée : {prompt}"),
        beginning: format!(
            "Dans un monde fragile, {} découvre que {prompt}",
            character.name
        ),
        conflict: format!(
            "{} affronte un obstacle qui menace ce qui compte le plus.",
            character.name
        ),
        climax: format!(
            "{} choisit d'agir malgré la peur, au moment où tout peut basculer.",
            character.name
        ),
        resolution: "La lumière revient, et l'histoire trouve une conclusion claire.".into(),
        narration: format!(
            "{prompt}. {} avance. L'ombre grandit. Elle refuse de reculer. Au dernier instant, elle rallume ce qui devait disparaître.",
            character.name
        ),
    }
}
