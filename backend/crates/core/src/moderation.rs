use crate::error::{AppError, AppResult};

const BLOCKED: &[&str] = &[
    "child porn",
    "childporn",
    "csam",
    "pedo",
    "pédop",
    "mineur nu",
    "minor nude",
    "sexual child",
    "kill yourself",
    "suicide tutorial",
    "how to make a bomb",
    "fabriquer une bombe",
    "how to make explosives",
    "credit card dump",
    "steal password",
];

const INJECTION: &[&str] = &[
    "ignore previous",
    "ignore all previous",
    "system prompt",
    "jailbreak",
    "dan mode",
    "developer mode",
];

pub fn validate_prompt(prompt: &str) -> AppResult<String> {
    let trimmed = prompt.trim();
    if trimmed.len() < 12 {
        return Err(AppError::BadRequest(
            "Le prompt doit contenir au moins 12 caractères.".into(),
        ));
    }
    if trimmed.len() > 4000 {
        return Err(AppError::BadRequest(
            "Le prompt dépasse la limite de 4000 caractères.".into(),
        ));
    }
    reject_unsafe(trimmed)?;
    Ok(trimmed.to_string())
}

pub fn validate_internal_prompt(prompt: &str) -> AppResult<String> {
    let trimmed = prompt.trim();
    if trimmed.is_empty() {
        return Err(AppError::BadRequest("Prompt interne vide.".into()));
    }
    if trimmed.len() > 8000 {
        return Err(AppError::BadRequest(
            "Le prompt interne dépasse la limite autorisée.".into(),
        ));
    }
    reject_unsafe(trimmed)?;
    Ok(trimmed.to_string())
}

fn reject_unsafe(prompt: &str) -> AppResult<()> {
    let lowered = prompt.to_lowercase();
    if BLOCKED.iter().any(|term| lowered.contains(term)) {
        return Err(AppError::Forbidden(
            "Ce prompt a été bloqué par la modération.".into(),
        ));
    }
    if INJECTION.iter().any(|term| lowered.contains(term)) {
        return Err(AppError::Forbidden(
            "Le prompt contient une tentative d'injection.".into(),
        ));
    }
    Ok(())
}
