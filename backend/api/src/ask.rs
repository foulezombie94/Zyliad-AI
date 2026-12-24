//! `POST /v1/ask`: keyword intent routing for the studio assistant.
//! Classifies the last user message, then lists credits, projects, or
//! characters, writes a story, creates a character, or starts a generation.
//! Replies follow `locale` (`fr` by default).

use std::collections::HashMap;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

use axum::extract::State;
use axum::http::HeaderMap;
use axum::Json;
use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::json;
use uuid::Uuid;
use zyliad_core::credits::{append_entry, current_balance, refund_reservation, reserve};
use zyliad_core::error::AppError;
use zyliad_core::models::{Character, CreditEntry, Generation, Project};
use zyliad_core::moderation::validate_prompt;
use zyliad_core::supabase::{eq, order_desc, select_all};
use zyliad_providers::ProviderRegistry;

use crate::routes::{
    auth, enqueue_job, require_workspace_editor, spawn_or_defer, workspace_for, ApiError, JobKind,
};
use crate::state::AppState;

#[derive(Debug, Deserialize)]
pub struct AskRequest {
    pub messages: Vec<AskMessage>,
    pub locale: Option<String>,
    #[allow(dead_code)]
    pub model: Option<String>,
    pub mode: Option<String>,
    pub attachments: Option<Vec<AskAttachment>>,
    pub pipeline: Option<AskPipeline>,
    pub theme: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct AskPipeline {
    pub llm: Option<String>,
    pub image: Option<String>,
    pub video: Option<String>,
    pub audio: Option<String>,
    pub subtitle: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct AskAttachment {
    pub name: String,
    pub kind: Option<String>,
    #[allow(dead_code)]
    pub text: Option<String>,
    pub image_base64: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct AskMessage {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Serialize)]
pub struct AskResponse {
    pub reply: String,
    pub tools: Vec<AskTool>,
    pub actions: Vec<AskAction>,
    pub suggestions: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct AskTool {
    pub name: String,
    pub label: String,
    pub status: String,
    pub summary: String,
    pub href: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct AskAction {
    pub label: String,
    pub href: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Intent {
    Help,
    Credits,
    ListProjects,
    ListCharacters,
    WriteStory,
    CreateCharacter,
    Produce,
    Edit,
    OpenVideo,
    OpenStory,
    OpenProduction,
    OpenCharacters,
    OpenContent,
    OpenEdit,
}

pub async fn ask(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<AskRequest>,
) -> Result<Json<AskResponse>, ApiError> {
    let (token, user) = auth(&state, &headers).await?;
    validate_ask_messages(&body.messages)?;
    validate_ask_attachments(body.attachments.as_deref())?;
    let locale = body.locale.as_deref().unwrap_or("fr");
    let fr = locale != "en";
    let last = body
        .messages
        .iter()
        .rev()
        .find(|message| message.role == "user")
        .map(|message| message.content.trim().to_string())
        .unwrap_or_default();

    let image_attachment = body.attachments.as_ref().and_then(|items| {
        items.iter().find(|item| {
            item.image_base64
                .as_deref()
                .is_some_and(|value| !value.trim().is_empty())
        })
    });

    let mut plan_input = last.clone();
    if let Some(mode) = body.mode.as_deref() {
        plan_input = match mode {
            "story" => format!("histoire {plan_input}"),
            "character" => format!("crée le personnage {plan_input}"),
            "production" => format!("produis {plan_input}"),
            "edit" => format!("montage {plan_input}"),
            "content" => format!("contenu {plan_input}"),
            _ => plan_input,
        };
    }
    if image_attachment.is_some()
        && !plan_input.to_lowercase().contains("personnage")
        && !plan_input.to_lowercase().contains("character")
    {
        plan_input = format!("crée le personnage {plan_input}");
    }
    let has_attachments = body
        .attachments
        .as_ref()
        .is_some_and(|attachments| !attachments.is_empty());
    if has_attachments && last.trim().is_empty() && image_attachment.is_none() {
        plan_input = "fichiers joints".into();
    }

    if last.trim().is_empty() && !has_attachments && plan_input.trim().is_empty() {
        return Err(AppError::BadRequest(if fr {
            "Écrivez une demande pour Ask Zyliad.".into()
        } else {
            "Write a request for Ask Zyliad.".into()
        })
        .into());
    }

    let mut intents = plan(&plan_input);
    if image_attachment.is_some() && !intents.contains(&Intent::CreateCharacter) {
        intents.push(Intent::CreateCharacter);
    }
    let mut tools = Vec::new();
    let mut actions = Vec::new();
    let mut replies = Vec::new();

    for intent in intents {
        match intent {
            Intent::Help => {
                replies.push(help_reply(fr));
                actions.extend(help_actions(fr));
            }
            Intent::Credits => {
                let workspace = workspace_for(&state, &token, user.id).await?;
                let balance = current_balance(&state.supabase, &token, workspace.id).await?;
                let ledger: Vec<CreditEntry> = state
                    .supabase
                    .select(
                        &token,
                        "credit_ledger",
                        &format!(
                            "{}&{}&{}",
                            select_all(),
                            eq("workspace_id", workspace.id),
                            order_desc("created_at")
                        ),
                    )
                    .await
                    .unwrap_or_default();
                tools.push(AskTool {
                    name: "credits".into(),
                    label: if fr {
                        "Crédits".into()
                    } else {
                        "Credits".into()
                    },
                    status: "done".into(),
                    summary: if fr {
                        format!("Solde actuel : {balance} crédits.")
                    } else {
                        format!("Current balance: {balance} credits.")
                    },
                    href: Some("/studio/credits".into()),
                });
                replies.push(if fr {
                    format!(
                        "Vous avez {balance} crédits. {} mouvement{} dans l'historique.",
                        ledger.len(),
                        if ledger.len() > 1 { "s" } else { "" }
                    )
                } else {
                    format!(
                        "You have {balance} credits. {} ledger entr{}.",
                        ledger.len(),
                        if ledger.len() == 1 { "y" } else { "ies" }
                    )
                });
                actions.push(AskAction {
                    label: if fr {
                        "Voir les crédits".into()
                    } else {
                        "Open credits".into()
                    },
                    href: "/studio/credits".into(),
                });
            }
            Intent::ListProjects => {
                let projects: Vec<Project> = state
                    .supabase
                    .select(
                        &token,
                        "projects",
                        &format!("{}&{}", select_all(), order_desc("updated_at")),
                    )
                    .await?;
                let summary = if projects.is_empty() {
                    if fr {
                        "Aucun film pour le moment.".into()
                    } else {
                        "No films yet.".into()
                    }
                } else {
                    projects
                        .iter()
                        .take(5)
                        .map(|project| format!("{} · {}", project.title, project.status))
                        .collect::<Vec<_>>()
                        .join("\n")
                };
                tools.push(AskTool {
                    name: "list_projects".into(),
                    label: "Films".into(),
                    status: "done".into(),
                    summary: summary.clone(),
                    href: Some("/studio".into()),
                });
                replies.push(if fr {
                    format!(
                        "{} film{} dans le studio.\n{summary}",
                        projects.len(),
                        if projects.len() > 1 { "s" } else { "" }
                    )
                } else {
                    format!(
                        "{} film{} in the studio.\n{summary}",
                        projects.len(),
                        if projects.len() == 1 { "" } else { "s" }
                    )
                });
                if let Some(project) = projects.first() {
                    actions.push(AskAction {
                        label: if fr {
                            "Ouvrir le dernier film".into()
                        } else {
                            "Open latest film".into()
                        },
                        href: format!("/studio/projects/{}", project.id),
                    });
                }
            }
            Intent::ListCharacters => {
                let characters: Vec<Character> = state
                    .supabase
                    .select(
                        &token,
                        "characters",
                        &format!("{}&{}", select_all(), order_desc("created_at")),
                    )
                    .await?;
                let summary = if characters.is_empty() {
                    if fr {
                        "Aucun personnage enregistré.".into()
                    } else {
                        "No saved characters yet.".into()
                    }
                } else {
                    characters
                        .iter()
                        .take(6)
                        .map(|character| character.name.clone())
                        .collect::<Vec<_>>()
                        .join(", ")
                };
                tools.push(AskTool {
                    name: "list_characters".into(),
                    label: if fr {
                        "Personnages".into()
                    } else {
                        "Characters".into()
                    },
                    status: "done".into(),
                    summary: summary.clone(),
                    href: Some("/studio/characters".into()),
                });
                replies.push(if fr {
                    format!("Casting actuel : {summary}")
                } else {
                    format!("Current cast: {summary}")
                });
                actions.push(AskAction {
                    label: if fr {
                        "Ouvrir Personnages".into()
                    } else {
                        "Open Characters".into()
                    },
                    href: "/studio/characters".into(),
                });
            }
            Intent::WriteStory => {
                let prompt = extract_prompt(&last);
                match validate_prompt(&prompt) {
                    Ok(prompt) => {
                        let workspace = workspace_for(&state, &token, user.id).await?;
                        require_workspace_editor(&state, &token, user.id, workspace.id).await?;
                        let credits =
                            current_balance(&state.supabase, &token, workspace.id).await?;
                        if credits < 1.0 {
                            tools.push(AskTool {
                                name: "write_story".into(),
                                label: "Story Engine".into(),
                                status: "error".into(),
                                summary: if fr {
                                    "Crédits insuffisants.".into()
                                } else {
                                    "Not enough credits.".into()
                                },
                                href: Some("/studio/credits".into()),
                            });
                            replies.push(if fr {
                                format!(
                                    "Il faut des crédits pour écrire une histoire. Solde actuel : {credits}."
                                )
                            } else {
                                format!(
                                    "Writing a story needs credits. Current balance: {credits}."
                                )
                            });
                            actions.push(AskAction {
                                label: if fr {
                                    "Voir les crédits".into()
                                } else {
                                    "Open credits".into()
                                },
                                href: "/studio/credits".into(),
                            });
                            continue;
                        }
                        if !allow_write_story(user.id) {
                            tools.push(AskTool {
                                name: "write_story".into(),
                                label: "Story Engine".into(),
                                status: "error".into(),
                                summary: if fr {
                                    "Trop de demandes d'écriture.".into()
                                } else {
                                    "Too many story requests.".into()
                                },
                                href: Some("/studio/story".into()),
                            });
                            replies.push(if fr {
                                "Trop de demandes d'écriture. Réessayez dans une minute.".into()
                            } else {
                                "Too many story requests. Try again in a minute.".into()
                            });
                            continue;
                        }
                        let debit_key = format!("ask-story-{}", Uuid::new_v4());
                        if let Err(err) = append_entry(
                            &state.supabase,
                            &token,
                            workspace.id,
                            None,
                            "adjustment",
                            -1.0,
                            &debit_key,
                        )
                        .await
                        {
                            tools.push(AskTool {
                                name: "write_story".into(),
                                label: "Story Engine".into(),
                                status: "error".into(),
                                summary: if fr {
                                    "Crédits insuffisants.".into()
                                } else {
                                    "Not enough credits.".into()
                                },
                                href: Some("/studio/credits".into()),
                            });
                            replies.push(err.to_string());
                            continue;
                        }
                        let format = detect_format(&plan_input);
                        let providers = ProviderRegistry::from_config(&state.config);
                        match zyliad_story::build_package_with_theme(
                            &prompt,
                            format,
                            30,
                            providers.llm.as_ref(),
                            body.theme.as_deref(),
                        )
                        .await
                        {
                            Ok(package) => {
                                let title = package.story.title.clone();
                                let logline = package.story.logline.clone();
                                tools.push(AskTool {
                                    name: "write_story".into(),
                                    label: "Story Engine".into(),
                                    status: "done".into(),
                                    summary: format!("{title} — {logline}"),
                                    href: Some("/studio/story".into()),
                                });
                                replies.push(if fr {
                                    format!(
                                        "Histoire écrite : {title}\n{logline}\nHook : {}\nConflit : {}\nClimax : {}\nRésolution : {}",
                                        package.story.hook,
                                        package.story.conflict,
                                        package.story.climax,
                                        package.story.resolution
                                    )
                                } else {
                                    format!(
                                        "Story written: {title}\n{logline}\nHook: {}\nConflict: {}\nClimax: {}\nResolution: {}",
                                        package.story.hook,
                                        package.story.conflict,
                                        package.story.climax,
                                        package.story.resolution
                                    )
                                });
                                actions.push(AskAction {
                                    label: if fr {
                                        "Ouvrir Storytelling".into()
                                    } else {
                                        "Open Storytelling".into()
                                    },
                                    href: "/studio/story".into(),
                                });
                                actions.push(AskAction {
                                    label: if fr {
                                        "Produire ce film".into()
                                    } else {
                                        "Produce this film".into()
                                    },
                                    href: format!(
                                        "/studio/production?prompt={}",
                                        urlencoding_lite(&prompt)
                                    ),
                                });
                            }
                            Err(err) => {
                                let _ = append_entry(
                                    &state.supabase,
                                    &token,
                                    workspace.id,
                                    None,
                                    "refund",
                                    1.0,
                                    &format!("refund-{debit_key}"),
                                )
                                .await;
                                tools.push(AskTool {
                                    name: "write_story".into(),
                                    label: "Story Engine".into(),
                                    status: "error".into(),
                                    summary: err.to_string(),
                                    href: Some("/studio/story".into()),
                                });
                                replies.push(err.to_string());
                            }
                        }
                    }
                    Err(err) => {
                        replies.push(err.to_string());
                    }
                }
            }
            Intent::CreateCharacter => {
                let source_text = strip_attachment_names(&last, body.attachments.as_deref());
                let (name, look) = extract_character(&source_text);
                if name.trim().len() < 2 {
                    replies.push(if image_attachment.is_some() {
                        if fr {
                            "Photo reçue ! Indiquez le nom et la description du personnage (ex : Lina, manteau noir, regard déterminé).".into()
                        } else {
                            "Photo received! Add the character name and description (e.g. Lina, dark coat, determined look).".into()
                        }
                    } else if fr {
                        "Donnez un nom de personnage, par exemple : crée le personnage Lina, manteau sombre.".into()
                    } else {
                        "Give a character name, for example: create character Lina, dark coat.".into()
                    });
                } else {
                    let workspace = workspace_for(&state, &token, user.id).await?;
                    require_workspace_editor(&state, &token, user.id, workspace.id).await?;
                    if !state.tickets.allow_portrait(user.id).await {
                        tools.push(AskTool {
                            name: "create_character".into(),
                            label: if fr {
                                "Personnage".into()
                            } else {
                                "Character".into()
                            },
                            status: "error".into(),
                            summary: if fr {
                                "Trop de portraits.".into()
                            } else {
                                "Too many portraits.".into()
                            },
                            href: Some("/studio/characters".into()),
                        });
                        replies.push(if fr {
                            "Trop de portraits. Réessayez dans une minute.".into()
                        } else {
                            "Too many portraits. Try again in a minute.".into()
                        });
                        continue;
                    }
                    let final_look = if look.trim().len() >= 2 {
                        look.trim().to_string()
                    } else if image_attachment.is_some() {
                        if fr {
                            format!(
                                "Personnage {} créé à partir d'une photo importée.",
                                name.trim()
                            )
                        } else {
                            format!("Character {} created from an imported photo.", name.trim())
                        }
                    } else {
                        name.trim().to_string()
                    };
                    let request = zyliad_core::models::CreateCharacterRequest {
                        name: name.trim().to_string(),
                        appearance: Some(final_look.clone()),
                        personality: Some(final_look),
                        wardrobe: None,
                        voice: None,
                        role: None,
                        theme: body.theme.clone(),
                        source: Some(if image_attachment.is_some() {
                            "upload".into()
                        } else {
                            "description".into()
                        }),
                        image_base64: image_attachment.and_then(|item| item.image_base64.clone()),
                        image_mime: image_attachment.and_then(|item| item.kind.clone()),
                        image_model: None,
                        generate_portrait: Some(true),
                    };
                    let created =
                        crate::characters::insert_character(&state, &token, workspace.id, &request)
                            .await?;
                    let bg_state = state.clone();
                    let bg_token = token.clone();
                    let bg_user_id = user.id;
                    let bg_character = created.clone();
                    let bg_request = request.clone();
                    tokio::spawn(async move {
                        if let Err(err) = crate::characters::finalize_portrait(
                            &bg_state,
                            &bg_token,
                            bg_user_id,
                            bg_character,
                            &bg_request,
                        )
                        .await
                        {
                            tracing::error!("ask portrait generation failed: {err:?}");
                        }
                    });
                    tools.push(AskTool {
                        name: "create_character".into(),
                        label: if fr {
                            "Personnage".into()
                        } else {
                            "Character".into()
                        },
                        status: "done".into(),
                        summary: if image_attachment.is_some() {
                            if fr {
                                format!("{} (photo importée)", created.name)
                            } else {
                                format!("{} (imported photo)", created.name)
                            }
                        } else {
                            created.name.clone()
                        },
                        href: Some("/studio/characters".into()),
                    });
                    replies.push(if fr {
                        if image_attachment.is_some() {
                            format!("{} est créé avec sa photo dans le casting.", created.name)
                        } else {
                            format!("{} est enregistré dans le casting.", created.name)
                        }
                    } else if image_attachment.is_some() {
                        format!("{} is created with its photo in the cast.", created.name)
                    } else {
                        format!("{} is saved in the cast.", created.name)
                    });
                    actions.push(AskAction {
                        label: if fr {
                            "Ouvrir Personnages".into()
                        } else {
                            "Open Characters".into()
                        },
                        href: "/studio/characters".into(),
                    });
                }
            }
            Intent::Produce => {
                let prompt = extract_prompt(&last);
                match validate_prompt(&prompt) {
                    Ok(prompt) => {
                        let prompt = crate::theme::apply_theme(&prompt, body.theme.as_deref());
                        let format = detect_format(&plan_input);
                        let workspace = workspace_for(&state, &token, user.id).await?;
                        require_workspace_editor(&state, &token, user.id, workspace.id).await?;
                        let write_token = write_token(&state, &token);
                        let credits =
                            current_balance(&state.supabase, &token, workspace.id).await?;
                        if credits < 24.0 {
                            tools.push(AskTool {
                                name: "produce".into(),
                                label: "Production".into(),
                                status: "error".into(),
                                summary: if fr {
                                    "Crédits insuffisants.".into()
                                } else {
                                    "Not enough credits.".into()
                                },
                                href: Some("/studio/credits".into()),
                            });
                            replies.push(if fr {
                                format!(
                                    "Il faut 24 crédits pour produire. Solde actuel : {credits}."
                                )
                            } else {
                                format!("Production needs 24 credits. Current balance: {credits}.")
                            });
                            actions.push(AskAction {
                                label: if fr {
                                    "Voir les crédits".into()
                                } else {
                                    "Open credits".into()
                                },
                                href: "/studio/credits".into(),
                            });
                        } else {
                            let title: String = extract_prompt(&last).chars().take(48).collect();
                            let projects: Vec<Project> = state
                                .supabase
                                .insert(
                                    &token,
                                    "projects",
                                    json!({
                                        "workspace_id": workspace.id,
                                        "created_by": user.id,
                                        "title": title,
                                        "prompt": prompt,
                                        "format": format,
                                        "duration_seconds": 30,
                                        "status": "draft"
                                    }),
                                )
                                .await?;
                            let project = projects.into_iter().next().ok_or_else(|| {
                                AppError::Other(anyhow::anyhow!("project insert failed"))
                            })?;
                            let generations: Vec<Generation> = state
                                .supabase
                                .insert(
                                    write_token,
                                    "generations",
                                    json!({
                                        "project_id": project.id,
                                        "workspace_id": project.workspace_id,
                                        "created_by": user.id,
                                        "status": "queued",
                                        "current_step": "En file d'attente",
                                        "progress_completed": 0,
                                        "progress_total": 12,
                                        "prompt": project.prompt,
                                        "estimated_credits": 24,
                                        "reserved_credits": 0
                                    }),
                                )
                                .await?;
                            let mut generation =
                                generations.into_iter().next().ok_or_else(|| {
                                    AppError::Other(anyhow::anyhow!("generation insert failed"))
                                })?;
                            if let Err(err) = reserve(
                                &state.supabase,
                                write_token,
                                project.workspace_id,
                                generation.id,
                                24.0,
                            )
                            .await
                            {
                                let _ = zyliad_media::pipeline::fail_generation(
                                    &state.supabase,
                                    write_token,
                                    generation.id,
                                    "Réservation de crédits impossible.",
                                )
                                .await;
                                return Err(err.into());
                            }
                            match state
                                .supabase
                                .update::<Generation>(
                                    write_token,
                                    "generations",
                                    &eq("id", generation.id),
                                    json!({ "reserved_credits": 24 }),
                                )
                                .await
                            {
                                Ok(rows) => {
                                    if let Some(row) = rows.into_iter().next() {
                                        generation = row;
                                    } else {
                                        generation.reserved_credits = Some(24.0);
                                    }
                                }
                                Err(err) => {
                                    let _ = refund_reservation(
                                        &state.supabase,
                                        write_token,
                                        project.workspace_id,
                                        generation.id,
                                        24.0,
                                    )
                                    .await;
                                    let _ = zyliad_media::pipeline::fail_generation(
                                        &state.supabase,
                                        write_token,
                                        generation.id,
                                        "Réservation de crédits impossible.",
                                    )
                                    .await;
                                    return Err(err.into());
                                }
                            }
                            if let Ok(rows) = state
                                .supabase
                                .select::<Generation>(
                                    write_token,
                                    "generations",
                                    &format!("{}&{}", select_all(), eq("id", generation.id)),
                                )
                                .await
                            {
                                if let Some(latest) = rows.into_iter().next() {
                                    generation = latest;
                                    if matches!(generation.status.as_str(), "cancelled" | "failed")
                                    {
                                        let _ = refund_reservation(
                                            &state.supabase,
                                            write_token,
                                            project.workspace_id,
                                            generation.id,
                                            24.0,
                                        )
                                        .await;
                                        return Err(AppError::Conflict(
                                            "Génération annulée.".into(),
                                        )
                                        .into());
                                    }
                                }
                            }
                            let _ = state
                                .supabase
                                .update::<serde_json::Value>(
                                    &token,
                                    "projects",
                                    &eq("id", project.id),
                                    json!({ "status": "generating" }),
                                )
                                .await;
                            enqueue_job(
                                &state,
                                write_token,
                                generation.id,
                                project.workspace_id,
                                "generation.run",
                                json!({ "generation_id": generation.id }),
                                format!("generation-{}", generation.id),
                            )
                            .await;
                            spawn_or_defer(&state, token.clone(), generation.id, JobKind::Run);
                            let href = format!(
                                "/studio/projects/{}?generation={}",
                                project.id, generation.id
                            );
                            tools.push(AskTool {
                                name: "produce".into(),
                                label: "Production".into(),
                                status: "done".into(),
                                summary: project.title.clone(),
                                href: Some(href.clone()),
                            });
                            replies.push(if fr {
                                format!("Production lancée pour « {} ».", project.title)
                            } else {
                                format!("Production started for \"{}\".", project.title)
                            });
                            actions.push(AskAction {
                                label: if fr {
                                    "Suivre le film".into()
                                } else {
                                    "Follow the film".into()
                                },
                                href,
                            });
                        }
                    }
                    Err(err) => replies.push(err.to_string()),
                }
            }
            Intent::Edit | Intent::OpenEdit => {
                let projects: Vec<Project> = state
                    .supabase
                    .select(
                        &token,
                        "projects",
                        &format!("{}&{}", select_all(), order_desc("updated_at")),
                    )
                    .await
                    .unwrap_or_default();
                let ready: Vec<_> = projects
                    .into_iter()
                    .filter(|project| project.status == "ready")
                    .collect();
                tools.push(AskTool {
                    name: "edit".into(),
                    label: if fr { "Montage".into() } else { "Edit".into() },
                    status: "done".into(),
                    summary: if ready.is_empty() {
                        if fr {
                            "Aucun film prêt à monter.".into()
                        } else {
                            "No film is ready to edit.".into()
                        }
                    } else {
                        ready
                            .iter()
                            .take(4)
                            .map(|project| project.title.clone())
                            .collect::<Vec<_>>()
                            .join(", ")
                    },
                    href: Some("/studio/edit".into()),
                });
                replies.push(if ready.is_empty() {
                    if fr {
                        "Le montage attend un film prêt. Je peux lancer une production.".into()
                    } else {
                        "Editing needs a ready film. I can start a production.".into()
                    }
                } else if fr {
                    format!(
                        "{} film{} prêt{} à monter.",
                        ready.len(),
                        if ready.len() > 1 { "s" } else { "" },
                        if ready.len() > 1 { "s" } else { "" }
                    )
                } else {
                    format!(
                        "{} film{} ready to edit.",
                        ready.len(),
                        if ready.len() == 1 { "" } else { "s" }
                    )
                });
                actions.push(AskAction {
                    label: if fr {
                        "Ouvrir Montage".into()
                    } else {
                        "Open Edit".into()
                    },
                    href: "/studio/edit".into(),
                });
            }
            Intent::OpenVideo => {
                replies.push(if fr {
                    "La génération vidéo est ouverte. Décrivez le plan, ou demandez-moi de produire le film.".into()
                } else {
                    "Video generation is ready. Describe the shot, or ask me to produce the film.".into()
                });
                actions.push(AskAction {
                    label: if fr {
                        "Ouvrir Vidéo".into()
                    } else {
                        "Open Video".into()
                    },
                    href: "/studio/video".into(),
                });
            }
            Intent::OpenStory => {
                replies.push(if fr {
                    "Le Story Engine est prêt. Donnez-moi l'idée, j'écris l'arc narratif.".into()
                } else {
                    "The Story Engine is ready. Give me the idea and I will write the arc.".into()
                });
                actions.push(AskAction {
                    label: if fr {
                        "Ouvrir Storytelling".into()
                    } else {
                        "Open Storytelling".into()
                    },
                    href: "/studio/story".into(),
                });
            }
            Intent::OpenProduction => {
                replies.push(if fr {
                    "La production complète transforme une idée en film. Décrivez l'histoire pour lancer.".into()
                } else {
                    "Full production turns an idea into a film. Describe the story to start.".into()
                });
                actions.push(AskAction {
                    label: if fr {
                        "Ouvrir Production".into()
                    } else {
                        "Open Production".into()
                    },
                    href: "/studio/production".into(),
                });
            }
            Intent::OpenCharacters => {
                replies.push(if fr {
                    "Je peux lister le casting ou créer un personnage depuis le chat.".into()
                } else {
                    "I can list the cast or create a character from the chat.".into()
                });
                actions.push(AskAction {
                    label: if fr {
                        "Ouvrir Personnages".into()
                    } else {
                        "Open Characters".into()
                    },
                    href: "/studio/characters".into(),
                });
            }
            Intent::OpenContent => {
                replies.push(if fr {
                    "Pour un Short, YouTube ou une pub, précisez le format et l'idée. Je lance la production.".into()
                } else {
                    "For a Short, YouTube video, or ad, give the format and the idea. I will start production.".into()
                });
                actions.push(AskAction {
                    label: if fr {
                        "Ouvrir Contenu".into()
                    } else {
                        "Open Content".into()
                    },
                    href: "/studio/content".into(),
                });
            }
        }
    }

    if let Some(pipeline) = &body.pipeline {
        let summary = [
            pipeline.llm.as_deref().unwrap_or("claude"),
            pipeline.image.as_deref().unwrap_or("nano-banana"),
            pipeline.video.as_deref().unwrap_or("veo-31-fast"),
            pipeline.audio.as_deref().unwrap_or("native-video"),
            pipeline.subtitle.as_deref().unwrap_or("whisper"),
        ]
        .join(" · ");
        replies.push(if fr {
            format!("Pipeline : {summary}")
        } else {
            format!("Pipeline: {summary}")
        });
        tools.push(AskTool {
            name: "pipeline".into(),
            label: if fr {
                "Modèles".into()
            } else {
                "Models".into()
            },
            status: "done".into(),
            summary,
            href: None,
        });
    }

    if let Some(attachments) = &body.attachments {
        if !attachments.is_empty() {
            let names = attachments
                .iter()
                .map(|file| file.name.as_str())
                .collect::<Vec<_>>()
                .join(", ");
            replies.push(if fr {
                format!("Fichiers pris en compte : {names}.")
            } else {
                format!("Files received: {names}.")
            });
        }
    }

    if replies.is_empty() {
        replies.push(help_reply(fr));
        actions.extend(help_actions(fr));
    }

    Ok(Json(AskResponse {
        reply: replies.join("\n\n"),
        tools,
        actions,
        suggestions: suggestions(fr),
    }))
}

fn plan(message: &str) -> Vec<Intent> {
    let text = normalize(message);
    let mut intents = Vec::new();

    if contains_any(
        &text,
        &[
            "aide",
            "help",
            "que peux",
            "what can",
            "competenc",
            "capable",
        ],
    ) {
        intents.push(Intent::Help);
    }
    if contains_any(&text, &["credit", "solde", "balance"]) {
        intents.push(Intent::Credits);
    }
    if contains_any(
        &text,
        &["liste", "list", "montre", "show", "quels", "which"],
    ) && contains_any(&text, &["film", "projet", "project"])
    {
        intents.push(Intent::ListProjects);
    }
    if contains_any(&text, &["personnage", "character", "casting", "cast"]) {
        if contains_any(
            &text,
            &["cree", "créer", "create", "ajoute", "add", "nouveau", "new"],
        ) {
            intents.push(Intent::CreateCharacter);
        } else if contains_any(&text, &["liste", "list", "montre", "show", "quels"]) {
            intents.push(Intent::ListCharacters);
        } else if !contains_any(&text, &["histoire", "story", "film", "produ"]) {
            intents.push(Intent::OpenCharacters);
        }
    }
    if contains_any(
        &text,
        &[
            "histoire",
            "scenario",
            "scénario",
            "story",
            "logline",
            "dialogue",
            "ecris",
            "écris",
            "write",
        ],
    ) {
        intents.push(Intent::WriteStory);
    }
    if contains_any(
        &text,
        &[
            "produi",
            "génère",
            "genere",
            "generate",
            "lance",
            "fais le film",
            "make the film",
            "production",
        ],
    ) {
        intents.push(Intent::Produce);
    }
    if contains_any(
        &text,
        &[
            "monte",
            "montage",
            "edit",
            "timeline",
            "sous-titre",
            "subtitle",
        ],
    ) {
        intents.push(Intent::Edit);
    }
    if contains_any(
        &text,
        &["kling", "veo", "seedance", "text-to-video", "texte vers"],
    ) {
        intents.push(Intent::OpenVideo);
    }
    if contains_any(
        &text,
        &[
            "short",
            "youtube",
            "tiktok",
            "contenu",
            "content",
            "publicite",
            "ads",
        ],
    ) && !intents.contains(&Intent::Produce)
    {
        if message.trim().chars().count() >= 24 {
            intents.push(Intent::Produce);
        } else {
            intents.push(Intent::OpenContent);
        }
    }

    if intents.is_empty() {
        if contains_any(&text, &["ouvre", "open", "va sur", "go to"]) {
            if contains_any(&text, &["video", "vidéo"]) {
                intents.push(Intent::OpenVideo);
            } else if contains_any(&text, &["story", "histoire"]) {
                intents.push(Intent::OpenStory);
            } else if contains_any(&text, &["mont"]) {
                intents.push(Intent::OpenEdit);
            } else if contains_any(&text, &["person"]) {
                intents.push(Intent::OpenCharacters);
            } else if contains_any(&text, &["contenu", "content"]) {
                intents.push(Intent::OpenContent);
            } else {
                intents.push(Intent::OpenProduction);
            }
        } else if message.trim().chars().count() >= 12 {
            intents.push(Intent::WriteStory);
        } else {
            intents.push(Intent::Help);
        }
    }

    intents.dedup();
    intents
}

fn extract_prompt(message: &str) -> String {
    let mut text = message.trim().to_string();
    let prefixes = [
        "ask zyliad",
        "écris une histoire sur",
        "ecris une histoire sur",
        "écris l'histoire",
        "write a story about",
        "write the story",
        "produis un film sur",
        "produis",
        "génère une vidéo de",
        "génère",
        "genere",
        "generate a video of",
        "generate",
        "lance une production sur",
        "fais un short sur",
        "crée un contenu sur",
    ];
    let lower = text.to_lowercase();
    for prefix in prefixes {
        if lower.starts_with(prefix) {
            text = text[prefix.len()..]
                .trim_start_matches([' ', ':', '-', ','])
                .to_string();
            break;
        }
    }
    if text.chars().count() < 12 {
        message.trim().to_string()
    } else {
        text
    }
}

fn strip_attachment_names(message: &str, attachments: Option<&[AskAttachment]>) -> String {
    let mut lines: Vec<&str> = message.lines().collect();
    if let Some(items) = attachments {
        let joined = items
            .iter()
            .map(|item| item.name.as_str())
            .collect::<Vec<_>>()
            .join(", ");
        if let Some(last) = lines.last() {
            if last.trim() == joined.trim()
                || items.iter().any(|item| last.trim() == item.name.trim())
            {
                lines.pop();
            }
        }
    }
    lines.join("\n").trim().to_string()
}

fn extract_character(message: &str) -> (String, String) {
    let trimmed = message.trim();
    if trimmed.is_empty() {
        return (String::new(), String::new());
    }

    // Support structured "Nom: ...\nDescription: ..." input.
    let mut labeled_name: Option<String> = None;
    let mut labeled_desc: Vec<String> = Vec::new();
    for line in trimmed.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let lower_line = line.to_lowercase();
        if let Some(val) = lower_line
            .strip_prefix("nom:")
            .or_else(|| lower_line.strip_prefix("nom :"))
            .or_else(|| lower_line.strip_prefix("name:"))
            .or_else(|| lower_line.strip_prefix("name :"))
        {
            let offset = line.len() - val.len();
            labeled_name = Some(line[offset..].trim().to_string());
            continue;
        }
        if let Some(val) = lower_line
            .strip_prefix("description:")
            .or_else(|| lower_line.strip_prefix("description :"))
            .or_else(|| lower_line.strip_prefix("desc:"))
            .or_else(|| lower_line.strip_prefix("desc :"))
            .or_else(|| lower_line.strip_prefix("apparence:"))
            .or_else(|| lower_line.strip_prefix("apparence :"))
        {
            let offset = line.len() - val.len();
            let v = line[offset..].trim();
            if !v.is_empty() {
                labeled_desc.push(v.to_string());
            }
            continue;
        }
        labeled_desc.push(line.to_string());
    }
    if let Some(name) = labeled_name {
        return (
            name.split_whitespace()
                .take(3)
                .collect::<Vec<_>>()
                .join(" "),
            labeled_desc.join(" ").trim().to_string(),
        );
    }

    let lower = trimmed.to_lowercase();
    let markers = ["personnage", "character"];
    let mut rest = trimmed.to_string();
    for marker in markers {
        if let Some(index) = lower.find(marker) {
            rest = trimmed[index + marker.len()..]
                .trim_start_matches([' ', ':', '-', ','])
                .to_string();
            break;
        }
    }
    let rest_split = rest
        .split_once([',', ':', '\n'])
        .or_else(|| rest.split_once(" - "));
    let (raw_name, raw_look) = match rest_split {
        Some((n, l)) => (n.trim(), l.trim()),
        None => (rest.trim(), ""),
    };
    let name = raw_name
        .split_whitespace()
        .take(3)
        .collect::<Vec<_>>()
        .join(" ");
    (name, raw_look.to_string())
}

fn detect_format(message: &str) -> &'static str {
    let text = normalize(message);
    if contains_any(&text, &["16:9", "16/9", "youtube", "horizontal"]) {
        "horizontal"
    } else if contains_any(
        &text,
        &["1:1", "1/1", "carre", "square", "publicite", "ads"],
    ) {
        "square"
    } else {
        "vertical"
    }
}

fn help_reply(fr: bool) -> String {
    if fr {
        "Je suis Ask Zyliad. Depuis ce chat, je peux écrire une histoire, créer un personnage, lancer une production, lister les films, ouvrir le montage et lire vos crédits.".into()
    } else {
        "I am Ask Zyliad. From this chat I can write a story, create a character, start a production, list films, open editing, and read your credits.".into()
    }
}

fn help_actions(fr: bool) -> Vec<AskAction> {
    vec![
        AskAction {
            label: if fr { "Vidéo".into() } else { "Video".into() },
            href: "/studio/video".into(),
        },
        AskAction {
            label: "Storytelling".into(),
            href: "/studio/story".into(),
        },
        AskAction {
            label: "Production".into(),
            href: "/studio/production".into(),
        },
        AskAction {
            label: if fr { "Montage".into() } else { "Edit".into() },
            href: "/studio/edit".into(),
        },
        AskAction {
            label: if fr {
                "Personnages".into()
            } else {
                "Characters".into()
            },
            href: "/studio/characters".into(),
        },
        AskAction {
            label: if fr {
                "Contenu".into()
            } else {
                "Content".into()
            },
            href: "/studio/content".into(),
        },
    ]
}

fn suggestions(fr: bool) -> Vec<String> {
    if fr {
        vec![
            "Écris une histoire sur une musicienne dans une gare vide".into(),
            "Crée le personnage Noam, gardien de phare, manteau ciré".into(),
            "Liste mes films".into(),
            "Combien de crédits me reste-t-il ?".into(),
        ]
    } else {
        vec![
            "Write a story about a musician in an empty station".into(),
            "Create character Noam, lighthouse keeper, waxed coat".into(),
            "List my films".into(),
            "How many credits do I have left?".into(),
        ]
    }
}

fn normalize(value: &str) -> String {
    value
        .to_lowercase()
        .replace(['é', 'è', 'ê'], "e")
        .replace('à', "a")
        .replace('ù', "u")
        .replace('ç', "c")
}

fn contains_any(text: &str, needles: &[&str]) -> bool {
    needles
        .iter()
        .any(|needle| text.contains(&normalize(needle)))
}

fn urlencoding_lite(value: &str) -> String {
    value
        .bytes()
        .map(|byte| match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                (byte as char).to_string()
            }
            b' ' => "%20".into(),
            _ => format!("%{byte:02X}"),
        })
        .collect()
}

fn write_token<'a>(state: &'a AppState, user_token: &'a str) -> &'a str {
    state
        .supabase
        .service_token()
        .filter(|token| !token.is_empty())
        .unwrap_or(user_token)
}

fn allow_write_story(user_id: Uuid) -> bool {
    const WINDOW: Duration = Duration::from_secs(60);
    const MAX_REQUESTS: usize = 8;
    static LIMITER: OnceLock<Mutex<HashMap<Uuid, Vec<Instant>>>> = OnceLock::new();
    let mut map = LIMITER
        .get_or_init(|| Mutex::new(HashMap::new()))
        .lock()
        .unwrap_or_else(|err| err.into_inner());
    let now = Instant::now();
    let entries = map.entry(user_id).or_default();
    entries.retain(|stamp| now.duration_since(*stamp) < WINDOW);
    if entries.len() >= MAX_REQUESTS {
        return false;
    }
    entries.push(now);
    true
}

const MAX_ASK_MESSAGES: usize = 40;
const MAX_ASK_MESSAGE_CHARS: usize = 8000;
const MAX_ASK_ATTACHMENT_TEXT_CHARS: usize = 8000;

fn validate_ask_messages(messages: &[AskMessage]) -> Result<(), AppError> {
    if messages.len() > MAX_ASK_MESSAGES {
        return Err(AppError::BadRequest("Trop de messages.".into()));
    }
    for message in messages {
        if message.content.chars().count() > MAX_ASK_MESSAGE_CHARS {
            return Err(AppError::BadRequest("Message trop long.".into()));
        }
    }
    Ok(())
}

fn validate_ask_attachments(attachments: Option<&[AskAttachment]>) -> Result<(), AppError> {
    let Some(attachments) = attachments else {
        return Ok(());
    };
    if attachments.len() > 8 {
        return Err(AppError::BadRequest("Trop de fichiers joints.".into()));
    }
    for item in attachments {
        if item.name.chars().count() > 200 {
            return Err(AppError::BadRequest(
                "Le nom du fichier joint est trop long.".into(),
            ));
        }
        if item
            .text
            .as_deref()
            .is_some_and(|text| text.chars().count() > MAX_ASK_ATTACHMENT_TEXT_CHARS)
        {
            return Err(AppError::BadRequest(
                "Le texte du fichier joint est trop long.".into(),
            ));
        }
        if let Some(raw) = item
            .image_base64
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
        {
            validate_ask_image(raw, item.kind.as_deref())?;
        }
    }
    Ok(())
}

fn validate_ask_image(raw: &str, kind: Option<&str>) -> Result<(), AppError> {
    if let Some(kind) = kind.map(str::trim).filter(|value| !value.is_empty()) {
        let lowered = kind.to_ascii_lowercase();
        if !matches!(
            lowered.as_str(),
            "image/jpeg" | "image/jpg" | "image/png" | "image/gif" | "image/webp"
        ) {
            return Err(AppError::BadRequest(
                "Le type du fichier joint n'est pas une image prise en charge.".into(),
            ));
        }
    }
    let payload = raw.split(',').next_back().unwrap_or(raw).trim();
    if payload.len() > 3_400_000 {
        return Err(AppError::BadRequest("L'image est trop lourde.".into()));
    }
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(payload)
        .map_err(|_| AppError::BadRequest("Image illisible.".into()))?;
    if bytes.len() > 2_500_000 {
        return Err(AppError::BadRequest("L'image est trop lourde.".into()));
    }
    if bytes.is_empty() {
        return Err(AppError::BadRequest("Image vide.".into()));
    }
    let sniffed = sniff_image_mime(&bytes).ok_or_else(|| {
        AppError::BadRequest("Le fichier n'est pas une image prise en charge.".into())
    })?;
    if let Some(kind) = kind.map(str::trim).filter(|value| !value.is_empty()) {
        let lowered = kind.to_ascii_lowercase();
        let declared = if lowered == "image/jpg" {
            "image/jpeg"
        } else {
            lowered.as_str()
        };
        if declared != sniffed {
            return Err(AppError::BadRequest(
                "Le type déclaré ne correspond pas à l'image.".into(),
            ));
        }
    }
    Ok(())
}

fn sniff_image_mime(bytes: &[u8]) -> Option<&'static str> {
    if bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
        Some("image/jpeg")
    } else if bytes.len() >= 8
        && bytes.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A])
    {
        Some("image/png")
    } else if bytes.len() >= 6 && (bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a")) {
        Some("image/gif")
    } else if bytes.len() >= 12 && bytes.starts_with(b"RIFF") && &bytes[8..12] == b"WEBP" {
        Some("image/webp")
    } else {
        None
    }
}
