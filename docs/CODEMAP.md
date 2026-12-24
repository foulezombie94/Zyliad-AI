# Carte du code

Où chercher chaque préoccupation. Comportement runtime : [ARCHITECTURE.md](./ARCHITECTURE.md). Parcours produit : [PRODUCT.md](./PRODUCT.md). Installation : [ONBOARDING.md](./ONBOARDING.md).

## Processus

| Préoccupation | Emplacement |
| --- | --- |
| Démarrage API, CORS, limite de corps 80 Mio | `backend/api/src/main.rs` |
| État partagé API (`Config`, Supabase, tickets, hub éditeur) | `backend/api/src/state.rs`, `backend/api/src/lib.rs` |
| Boucle worker (jobs, reconciler, exports éditeur) | `backend/worker/src/main.rs` |
| Seuils de lock / tentatives worker | `backend/worker/src/jobs.rs` |
| Réconciliation jobs vidéo et générations bloquées | `backend/worker/src/reconciler.rs` |
| Config / variables d’environnement | `backend/crates/core/src/config.rs` |

Sans `SUPABASE_SECRET_KEY`, l’API lance les générations en local (`spawn_or_defer` dans `routes.rs`) et le worker attend la clé service.

## HTTP et auth

| Préoccupation | Emplacement |
| --- | --- |
| Table des routes | `backend/api/src/routes.rs` (`router`) |
| Auth Bearer, workspace, file `jobs`, `spawn_or_defer` | `backend/api/src/routes.rs` (`auth`, `workspace_for`, `enqueue_job`, `spawn_or_defer`) |
| Client PostgREST / Auth Supabase | `backend/crates/core/src/supabase.rs` |
| Modèles JSON / SQL | `backend/crates/core/src/models.rs` |
| Erreurs API | `backend/crates/core/src/error.rs` |
| Modération des prompts | `backend/crates/core/src/moderation.rs` |

## Studio

| Préoccupation | Emplacement |
| --- | --- |
| Ask (`POST /v1/ask`) | `backend/api/src/ask.rs` |
| Séries et épisodes | `backend/api/src/series.rs` |
| Personnages et portraits | `backend/api/src/characters.rs`, `backend/crates/media/src/portrait.rs` |
| Thèmes visuels (suffixe de prompt) | `backend/api/src/theme.rs` |
| Crédits (`credit_ledger`) | `backend/crates/core/src/credits.rs` |
| SSE progression génération | `backend/api/src/sse.rs` |
| Tickets playback / SSE / éditeur | `backend/api/src/playback_tickets.rs` |
| Lecture fichier avec Range | `backend/api/src/http_range_stream.rs` |

## Génération film

| Préoccupation | Emplacement |
| --- | --- |
| Pipeline (`run_generation`, réassemblage, régénération de plan) | `backend/crates/media/src/pipeline.rs` |
| Brief, histoire, storyboard, plan de production | `backend/crates/story/src/` (`director.rs`, `lib.rs`, `storyboard.rs`, `planner.rs`, `visual.rs`, `quality.rs`) |
| Choix des providers selon les clés d’env | `backend/crates/providers/src/router.rs`, `registry.rs` |
| LLM, image, vidéo, TTS, lipsync | `backend/crates/providers/src/llm/`, `image/`, `video/`, `audio/`, `lipsync/` |
| FFmpeg (plans, concat, mix) | `backend/crates/media/src/ffmpeg.rs` |
| Timeline JSON depuis le storyboard | `backend/crates/media/src/timeline.rs` |
| Stockage génération (disque `STORAGE_DIR`) | `backend/crates/media/src/storage.rs` |

Les providers image/vidéo sont appelés, mais le clip livré est le rendu FFmpeg local. Les identifiants du catalogue UI (`frontend/src/lib/pipeline-models.ts`) ne sélectionnent pas le provider runtime.

## Éditeur

| Préoccupation | Emplacement |
| --- | --- |
| Module API éditeur | `backend/api/src/editor/mod.rs` |
| Uploads | `backend/api/src/editor/upload.rs` |
| Documents JSON | `backend/api/src/editor/documents.rs` |
| Exports (statut, fichier, annulation) | `backend/api/src/editor/export.rs` |
| Jobs d’export côté API | `backend/api/src/editor/jobs.rs` |
| Poller / hub d’exports | `backend/api/src/editor/hub.rs` |
| Repli disque `STORAGE_DIR/editor-state` | `backend/api/src/editor/disk_fallback.rs` |
| Validation MIME / clés | `backend/api/src/editor/validate.rs` |
| Rendu timeline | `backend/crates/media/src/edit/` |
| Runtime export (claim, sniff, storage bucket `editor`) | `backend/crates/media/src/editor_export/` |

## Données et frontend

| Préoccupation | Emplacement |
| --- | --- |
| Schéma SQL cœur | `backend/supabase/core_schema.sql` |
| Schéma SQL éditeur | `backend/supabase/editor_schema.sql` |
| Dictionnaire de données | [DATABASE.md](./DATABASE.md) |
| Client API frontend | `frontend/src/lib/api.ts` |
| Session Supabase | `frontend/src/lib/supabase/`, `frontend/src/proxy.ts` |
| Pages studio | `frontend/src/app/studio/` |
| Catalogue modèles UI | `frontend/src/lib/pipeline-models.ts` |
