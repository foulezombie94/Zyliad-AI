# API HTTP

Carte des routes exposées par `zyliad-api`. Source d’enregistrement : `backend/api/src/routes.rs`. Handlers associés : `ask.rs`, `characters.rs`, `series.rs`, `sse.rs`, `editor/`. Types : `backend/crates/core/src/models.rs`.

Base locale par défaut : `http://localhost:8080` (`API_BIND`). Le frontend appelle `NEXT_PUBLIC_API_URL`. Le simulateur iOS joint l’API sur `http://127.0.0.1:8080`.

## Conventions

### Auth

Sauf `GET /health` et `POST /v1/webhooks/{provider}` :

- En-tête `Authorization: Bearer <access_token>` (JWT session Supabase).
- L’API résout l’utilisateur via Supabase Auth (`user_from_token`).
- Le workspace est celui dont l’utilisateur est `owner_id`, sinon le premier `workspace_members`.
- Les JWT en query string sont refusés (`access_token` sur les fichiers et le SSE).

Tickets courts, sans JWT dans l’URL :

| Ticket | Émission | Durée | Usage |
| --- | --- | --- | --- |
| Lecture asset | `GET /v1/assets/{id}/playback` | 180 s | `GET /v1/assets/{id}/file?ticket=` |
| SSE génération | `GET /v1/generations/{id}/events-ticket` | 60 s, usage unique | `GET /v1/generations/{id}/events?ticket=` |
| Upload éditeur (repli disque) | `GET /v1/editor/uploads/{id}/url` | 180 s | `GET /v1/editor/uploads/{id}/file?ticket=` |

### Corps et CORS

- Taille max du corps : 80 Mio (`DefaultBodyLimit` dans `backend/api/src/lib.rs`).
- JSON : `Content-Type: application/json`, sauf upload éditeur (`multipart/form-data`).
- CORS : origine `CORS_ORIGIN` (défaut `http://localhost:3000`). Méthodes `GET`, `HEAD`, `POST`, `PATCH`, `DELETE`, `OPTIONS`. En-têtes exposés : `Content-Range`, `Accept-Ranges`, `Content-Length`, `Content-Type`. Les clients natifs (URLSession iOS) n’envoient pas d’en-tête `Origin` ; ces requêtes restent acceptées. CORS ne s’applique qu’au navigateur.

### Erreurs

Les handlers métier renvoient le texte de `AppError` (`backend/crates/core/src/error.rs`), pas un objet JSON d’erreur.

| Variante | HTTP |
| --- | --- |
| `BadRequest` | 400 |
| `Unauthorized` | 401 |
| `Forbidden` | 403 |
| `NotFound` | 404 |
| `Conflict` | 409 |
| `Provider` | 502 |
| `Other` | 500 |

### Jobs de génération

`POST` de génération, réassemblage ou régénération de plan :

1. Insère une ligne `jobs`.
2. Si `SUPABASE_SECRET_KEY` est définie, l’API n’exécute pas le travail (`spawn_or_defer` retourne) ; le worker claim le job.
3. Sinon, l’API lance le pipeline dans le processus avec le jeton utilisateur.

Une génération réserve 24 crédits. Solde insuffisant → 409 `Crédits insuffisants.`

### Identifiants de modèles (enregistrés, pas le runtime)

`image_model` acceptés : `nano-banana` (défaut), `nano-banana-pro`, `seedream`, `gpt-image`, `wan-2-7`. Toute autre valeur retombe sur `nano-banana`.

`video_model` acceptés : `veo-31-fast` (défaut), `grok-imagine`, `grok-imagine-15`, `veo-31-lite`, `veo-31-quality`, `seedance-2`, `seedance-2-fast`, `seedance-2-mini`, `happyhorse-11`. Toute autre valeur retombe sur `veo-31-fast`.

Ces identifiants vont dans `production_plan`. Le provider runtime suit les variables d’environnement. Voir [ARCHITECTURE.md](ARCHITECTURE.md).

### Prompts

`validate_prompt` : 12 à 4000 caractères après trim, liste de termes bloqués, motifs d’injection. Échec → 400 ou 403.

Thèmes connus (`theme.rs`) : `realistic` (défaut), `fruit`, `anime`, `horror`, `clay`, `animals`, `objects`, `micro-drama`, `pov`, `vlog`, `explainer`. Un thème ajoute une ligne `Univers visuel : …` au prompt s’il n’y en a pas déjà.

---

## Index des routes

| Méthode | Chemin | Auth | Handler |
| --- | --- | --- | --- |
| `GET` | `/health` | non | closure `"ok"` |
| `GET` | `/v1/me` | Bearer | `routes::me` |
| `GET` | `/v1/projects` | Bearer | `routes::list_projects` |
| `POST` | `/v1/projects` | Bearer | `routes::create_project` |
| `GET` | `/v1/projects/{id}` | Bearer | `routes::get_project` |
| `POST` | `/v1/projects/{id}/generate` | Bearer | `routes::generate` |
| `GET` | `/v1/projects/{id}/generations` | Bearer | `routes::list_generations` |
| `GET` | `/v1/generations/{id}` | Bearer | `routes::get_generation` |
| `GET` | `/v1/generations/{id}/events` | ticket | `sse::generation_events` |
| `GET` | `/v1/generations/{id}/events-ticket` | Bearer | `sse::generation_events_ticket` |
| `GET` | `/v1/generations/{id}/assets` | Bearer | `routes::list_generation_assets` |
| `POST` | `/v1/generations/{id}/cancel` | Bearer | `routes::cancel` |
| `POST` | `/v1/generations/{id}/reassemble` | Bearer | `routes::reassemble_generation` |
| `POST` | `/v1/generations/{id}/edit` | Bearer | `routes::edit_generation` |
| `POST` | `/v1/generations/{id}/shots/{shot_id}/regenerate` | Bearer | `routes::regenerate_shot` |
| `PATCH` | `/v1/generations/{id}/shots/{shot_id}` | Bearer | `routes::patch_shot` |
| `POST` | `/v1/story/preview` | Bearer | `routes::preview_story` |
| `POST` | `/v1/ask` | Bearer | `ask::ask` |
| `GET` | `/v1/characters` | Bearer | `characters::list_characters` |
| `POST` | `/v1/characters` | Bearer | `characters::create_character` |
| `PATCH` | `/v1/characters/{id}` | Bearer | `characters::patch_character` |
| `DELETE` | `/v1/characters/{id}` | Bearer | `characters::delete_character` |
| `POST` | `/v1/characters/{id}/portrait` | Bearer | `characters::regenerate_portrait` |
| `GET` | `/v1/series` | Bearer | `series::list_series` |
| `POST` | `/v1/series` | Bearer | `series::create_series` |
| `GET` | `/v1/series/{id}` | Bearer | `series::get_series` |
| `PATCH` | `/v1/series/{id}` | Bearer | `series::patch_series` |
| `POST` | `/v1/series/{id}/characters` | Bearer | `series::attach_character` |
| `DELETE` | `/v1/series/{id}/characters/{character_id}` | Bearer | `series::detach_character` |
| `POST` | `/v1/series/{id}/episodes` | Bearer | `series::create_episode` |
| `GET` | `/v1/series/{id}/episodes/{episode_id}` | Bearer | `series::get_episode` |
| `PATCH` | `/v1/series/{id}/episodes/{episode_id}` | Bearer | `series::patch_episode` |
| `POST` | `/v1/series/{id}/episodes/{episode_id}/preview` | Bearer | `series::preview_episode` |
| `POST` | `/v1/series/{id}/episodes/{episode_id}/generate` | Bearer | `series::generate_episode` |
| `POST` | `/v1/series/{id}/ideas` | Bearer | `series::episode_ideas` |
| `PATCH` | `/v1/series/{id}/memory` | Bearer | `series::patch_memory` |
| `GET` | `/v1/credits` | Bearer | `routes::list_credits` |
| `GET` | `/v1/notifications` | Bearer | `routes::list_notifications` |
| `POST` | `/v1/notifications/{id}/read` | Bearer | `routes::read_notification` |
| `GET` | `/v1/assets/{id}/file` | Bearer ou ticket | `routes::asset_file` |
| `GET` | `/v1/assets/{id}/playback` | Bearer | `routes::asset_playback` |
| `POST` | `/v1/webhooks/{provider}` | secret optionnel | `routes::webhook` |
| `POST` | `/v1/editor/uploads` | Bearer | `editor::upload_media` |
| `GET` | `/v1/editor/uploads/{id}/url` | Bearer | `editor::upload_url` |
| `GET` | `/v1/editor/uploads/{id}/file` | Bearer ou ticket | `editor::upload_file` |
| `GET` | `/v1/editor/docs/{key}` | Bearer | `editor::load_document` |
| `POST` | `/v1/editor/docs` | Bearer | `editor::save_document` |
| `POST` | `/v1/editor/exports` | Bearer | `editor::start_export` |
| `GET` | `/v1/editor/exports/{id}` | Bearer | `editor::export_status` |
| `POST` | `/v1/editor/exports/{id}/cancel` | Bearer | `editor::cancel_export` |
| `POST` | `/v1/editor/exports/{id}/retry` | Bearer | `editor::retry_export` |
| `GET` | `/v1/editor/exports/{id}/url` | Bearer | `editor::export_url` |
| `GET` | `/v1/editor/exports/{id}/file` | Bearer | `editor::export_file` |

Les `{id}` sont des UUID, sauf `{shot_id}` (chaîne), `{key}` (clé de document) et `{provider}` (nom libre).

---

## Santé

### `GET /health`

Réponse : texte `ok`, HTTP 200. Pas d’auth. Utilisé comme contrôle de processus.

---

## Compte

### `GET /v1/me`

Réponse `MeResponse` :

```json
{
  "user_id": "uuid",
  "email": "user@example.com",
  "display_name": "…",
  "workspace_id": "uuid",
  "credits": 0.0
}
```

`display_name` vient de `profiles`. `credits` est le solde courant du workspace.

---

## Projets et générations

### `GET /v1/projects`

Liste `Project[]`, tri `updated_at` décroissant. RLS Supabase filtre le workspace.

`Project` : `id`, `workspace_id`, `created_by`, `title`, `prompt`, `format`, `duration_seconds`, `status`, `created_at`, `updated_at`.

### `POST /v1/projects`

Corps `CreateProjectRequest` :

| Champ | Type | Défaut |
| --- | --- | --- |
| `prompt` | string | requis, validé |
| `title` | string | 48 premiers caractères du prompt brut |
| `format` | string | `vertical` |
| `duration_seconds` | i32 | `30` |
| `theme` | string | optionnel, appliqué au prompt stocké |

Réponse : `Project` créé, `status` = `draft`.

### `GET /v1/projects/{id}`

Réponse : `Project`. 404 `Projet introuvable` si absent.

### `POST /v1/projects/{id}/generate`

Corps optionnel :

| Champ | Type | Défaut |
| --- | --- | --- |
| `image_model` | string | `nano-banana` |
| `video_model` | string | `veo-31-fast` |
| `music` | bool | `true` |
| `music_base64` | string | optionnel (data-URL ou base64) |
| `music_mime` | string | requis si musique fournie |

Musique : MP3, WAV, M4A, AAC, OGG ; max 15 Mo ; durée ffprobe ≤ 10 min. Fichier écrit sous `STORAGE_DIR/{workspace}/{generation}/music/custom.{ext}`.

Effets : vérifie le prompt (contexte série et thème retirés pour la modération), refuse si crédits < 24, crée une `Generation` `queued` (`progress_total` 12, `estimated_credits` 24), réserve 24 crédits, passe le projet en `generating`, enfile `generation.run`.

Réponse : `Generation`.

`Generation` : `id`, `project_id`, `workspace_id`, `created_by`, `status`, `current_step`, `progress_completed`, `progress_total`, `error_message`, `prompt`, `story`, `storyboard`, `production_plan`, `estimated_credits`, `reserved_credits`, `actual_credits`, `output_asset_id`, `created_at`.

### `GET /v1/projects/{id}/generations`

Liste `Generation[]` du projet, `created_at` décroissant.

### `GET /v1/generations/{id}`

Réponse : `Generation`. 404 `Génération introuvable`.

### `GET /v1/generations/{id}/events-ticket`

Vérifie que la génération appartient au workspace. Réponse :

```json
{
  "ticket": "uuid",
  "expires_in": 60,
  "url": "/v1/generations/{id}/events?ticket=…"
}
```

### `GET /v1/generations/{id}/events`

Query : `ticket` requis. `access_token` → 401 `access_token query is not accepted`. Ticket manquant ou invalide → 401.

Flux SSE, événement `generation.progress`, poll ~900 ms. Charge utile `ProgressEvent` :

```json
{
  "event": "generation.progress",
  "generation_id": "uuid",
  "status": "running",
  "progress": { "completed": 3, "total": 12 },
  "message": "…"
}
```

Le flux se termine quand `status` est `completed`, `failed` ou `cancelled`. Génération absente : événement `failed` / `Génération introuvable`.

### `GET /v1/generations/{id}/assets`

Liste `Asset[]`, `created_at` décroissant.

`Asset` : `id`, `workspace_id`, `project_id`, `generation_id`, `shot_id`, `kind`, `role`, `storage_provider`, `storage_key`, `mime_type`.

### `POST /v1/generations/{id}/cancel`

Annule via `cancel_generation`. Réponse : `{ "ok": true, "status": "cancelled" }`.

### `POST /v1/generations/{id}/reassemble`

Enfile `generation.reassemble`. Réponse : `{ "ok": true }`.

### `POST /v1/generations/{id}/edit`

Montage simple côté génération (distinct de l’éditeur timeline). Corps :

| Champ | Type | Défaut |
| --- | --- | --- |
| `clips` | tableau | requis, 1 à 40 |
| `clips[].shot_id` | string | requis |
| `clips[].in_point` | f64 | requis, ≥ 0 |
| `clips[].out_point` | f64 | requis, durée ≥ 0,1 s |
| `clips[].dialogue` | string | optionnel |
| `voice_volume` | f32 | `1.0` |
| `music_volume` | f32 | `0.22` |
| `voice_muted` | bool | `false` |
| `music_muted` | bool | `false` |
| `subtitles` | bool | `true` |

Chaque clip doit avoir un asset `kind=video` avec le même `shot_id`. Le rendu FFmpeg tourne en tâche de fond ; un asset `kind=export`, `role=edit` est inséré à la fin.

Réponse immédiate :

```json
{
  "ok": true,
  "status": "running",
  "editing": true,
  "generation": { }
}
```

La page projet actuelle n’appelle pas cette route. Le montage complet passe par `/studio/edit`.

### `POST /v1/generations/{id}/shots/{shot_id}/regenerate`

Enfile `shot.regenerate`. Réponse : `{ "ok": true, "shot_id": "…" }`.

### `PATCH /v1/generations/{id}/shots/{shot_id}`

Corps `PatchShotRequest` : `dialogue` et/ou `action`. Met à jour le plan dans `storyboard.shots`. 400 si le storyboard est absent.

Réponse : `Generation` mise à jour.

La page projet actuelle n’appelle pas cette route.

---

## Histoire et Ask

### `POST /v1/story/preview`

Corps `StoryPreviewRequest` : `prompt` (requis), `format` (défaut `vertical`), `duration_seconds` (défaut `30`), `theme` (optionnel).

Construit le package narratif (`build_package_with_theme`) sans créer de projet. Réponse : JSON du package (story, storyboard, plan).

Le frontend actuel n’appelle pas cette route.

### `POST /v1/ask`

Assistant studio. Classement par mots-clés du dernier message `role=user`. Réponses selon `locale` (`fr` par défaut ; toute valeur autre que `en` est traitée comme français).

Corps `AskRequest` :

| Champ | Type | Notes |
| --- | --- | --- |
| `messages` | `{ role, content }[]` | requis |
| `locale` | string | `fr` / `en` |
| `model` | string | accepté, non utilisé |
| `mode` | string | `story`, `character`, `production`, `edit`, `content` préfixent la demande |
| `attachments` | tableau | `name`, `kind`, `text` (ignoré), `image_base64` |
| `pipeline` | objet | `llm`, `image`, `video`, `audio`, `subtitle` — résumé dans la réponse, ne choisit pas le runtime |
| `theme` | string | optionnel |

Une image jointe pousse l’intention création de personnage. Message vide sans pièce jointe → 400.

Intentions possibles : aide, crédits, liste de projets, personnages, histoire, création de personnage, production, montage, contenu.

Réponse `AskResponse` :

```json
{
  "reply": "…",
  "tools": [{ "name": "…", "label": "…", "status": "…", "summary": "…", "href": null }],
  "actions": [{ "label": "…", "href": "/studio/…" }],
  "suggestions": ["…"]
}
```

Une production Ask peut créer projet + génération et réserver 24 crédits, comme `/generate`.

---

## Personnages

Liste : personnages du workspace avec `generation_id` nul, `created_at` décroissant.

`Character` : `id`, `workspace_id`, `project_id`, `generation_id`, `name`, `identity`, `appearance`, `voice`, `reference_asset_id`, `created_at`.

### `GET /v1/characters`

Réponse : `Character[]`.

### `POST /v1/characters`

Corps `CreateCharacterRequest` :

| Champ | Type | Notes |
| --- | --- | --- |
| `name` | string | requis, ≥ 2 caractères après trim |
| `appearance`, `personality`, `wardrobe`, `voice`, `role`, `theme`, `source` | string | optionnels |
| `image_base64`, `image_mime` | string | portrait de référence optionnel |
| `image_model` | string | enregistré, pas le runtime |
| `generate_portrait` | bool | défaut : génère le portrait en arrière-plan |

Réponse immédiate : `Character`. Le portrait (`finalize_portrait`) continue en tâche de fond sauf si `generate_portrait` vaut `false`.

### `PATCH /v1/characters/{id}`

Corps `PatchCharacterRequest` : champs optionnels `name`, `appearance`, `personality`, `wardrobe`, `voice`, `role`, `theme`. Fusion dans les JSON `appearance` / `identity` / `voice`.

Réponse : `Character`.

### `DELETE /v1/characters/{id}`

Retire les liens `series_characters`, puis le personnage. Réponse : `{ "ok": true }`.

### `POST /v1/characters/{id}/portrait`

Corps optionnel `CreateCharacterRequest`. Sans corps, reprend nom, description, thème, source et `image_model` du personnage. Relance `finalize_portrait` en arrière-plan.

Réponse : `Character` actuel (le portrait peut ne pas encore être prêt).

---

## Séries

Thèmes série : les thèmes connus plus `custom`. Format : `horizontal`, `square`, sinon `vertical`.

### `GET /v1/series`

Réponse : tableau d’objets `Series` aplatis plus `character_count` et `episode_count`. Tri `updated_at` décroissant.

`Series` : `id`, `workspace_id`, `created_by`, `title`, `logline`, `theme`, `custom_style`, `format`, `status`, `image_model`, `video_model`, `subtitles`, `music`, `created_at`, `updated_at`.

### `POST /v1/series`

Corps `CreateSeriesRequest` : `title` (≥ 2 caractères), `logline`, `theme`, `custom_style`, `format`, `image_model`, `video_model`, `subtitles`, `music`.

Crée aussi une ligne `series_memory` (`summary` = logline). `status` initial `draft`.

Réponse : `Series`.

### `GET /v1/series/{id}`

Réponse `SeriesDetail` : champs `Series` plus `characters`, `episodes`, `memory`.

`SeriesMemory` : `series_id`, `workspace_id`, `summary`, `events`, `relationships`, `locations`, `unresolved`, `character_arcs`, `updated_at`.

### `PATCH /v1/series/{id}`

Corps `PatchSeriesRequest` : champs optionnels `title`, `logline`, `format`, `status`, `custom_style`, `image_model`, `video_model`, `subtitles`, `music`. Les modèles sont normalisés.

Réponse : `Series`.

### `POST /v1/series/{id}/characters`

Corps `AttachSeriesCharacterRequest` :

- Si `character_id` est fourni : attache ce personnage.
- Sinon : crée un personnage (`name` requis côté création) puis l’attache. Portrait en arrière-plan.

`role` est stocké sur le lien `series_characters`.

Réponse : `Character`.

### `DELETE /v1/series/{id}/characters/{character_id}`

Retire le lien. Ne supprime pas le personnage. Réponse : `{ "ok": true }`.

### `POST /v1/series/{id}/episodes`

Corps `CreateEpisodeRequest` : `prompt` (validé), `title` optionnel (défaut `Épisode {n}`). Numéro = dernier + 1. Passe la série en `in_progress`.

Réponse : `Episode` (`status` `draft`).

`Episode` : `id`, `series_id`, `workspace_id`, `created_by`, `number`, `title`, `prompt`, `script`, `summary`, `status`, `project_id`, `generation_id`, `story`, `storyboard`, `created_at`, `updated_at`.

### `GET /v1/series/{id}/episodes/{episode_id}`

Réponse `EpisodeDetail` : `Episode` plus `scenes` (`EpisodeScene[]`, `scene_number` croissant).

`EpisodeScene` : `id`, `episode_id`, `workspace_id`, `scene_number`, `title`, `setting`, `action`, `dialogue`.

### `PATCH /v1/series/{id}/episodes/{episode_id}`

Corps `PatchEpisodeRequest` : `title`, `prompt` (revalidé), `script`, `summary`.

Réponse : `Episode`.

### `POST /v1/series/{id}/episodes/{episode_id}/preview`

Pas de corps. Construit le package à partir du prompt d’épisode, du thème de série et du contexte (personnages, mémoire). Durée fixe 30 s. Écrit script, résumé, story, storyboard, `status` `ready`, remplace `episode_scenes`, met à jour la mémoire.

Réponse : `EpisodeDetail`.

### `POST /v1/series/{id}/episodes/{episode_id}/generate`

Corps optionnel `GenerateEpisodeRequest` : `image_model`, `video_model`, `subtitles`, `music`. Défauts : réglages de la série.

Si le script est vide, appelle d’abord le preview. Crée un projet (`durée` 30) et une génération, réserve 24 crédits, lie l’épisode, enfile `generation.run`.

Réponse : `Generation`.

### `POST /v1/series/{id}/ideas`

Pas de corps. Demande 3 idées au LLM. En cas d’échec LLM, repli local de 3 idées.

Réponse : `{ "ideas": [{ "title", "prompt", "summary" }] }` (forme attendue ; le LLM peut renvoyer le JSON brut s’il respecte le schéma demandé).

### `PATCH /v1/series/{id}/memory`

Corps `PatchSeriesMemoryRequest` : `summary`, `events`, `relationships`, `locations`, `unresolved`, `character_arcs`.

Réponse : `SeriesMemory`.

---

## Crédits et notifications

### `GET /v1/credits`

Liste `CreditEntry[]` du workspace, `created_at` décroissant.

`CreditEntry` : `id`, `workspace_id`, `generation_id`, `entry_type`, `amount`, `balance_after`, `created_at`.

### `GET /v1/notifications`

Liste `Notification[]` de l’utilisateur, `created_at` décroissant.

`Notification` : `id`, `user_id`, `workspace_id`, `kind`, `title`, `body`, `data`, `read_at`, `created_at`.

### `POST /v1/notifications/{id}/read`

Pose `read_at` si l’id et `user_id` correspondent. Réponse : `{ "ok": true }`.

---

## Fichiers de génération

Stockage : disque `STORAGE_DIR`. Les réponses fichier supportent `Range` (`http_range_stream`).

### `GET /v1/assets/{id}/playback`

Vérifie que l’asset appartient au workspace. Émet un ticket 180 s.

```json
{
  "url": "/v1/assets/{id}/file?ticket=…",
  "expires_in": 180
}
```

Le client préfixe `NEXT_PUBLIC_API_URL`. Le query `w` est accepté par le parseur fichier et ignoré.

### `GET /v1/assets/{id}/file`

- `access_token` en query → 401.
- `ticket` : sert le fichier du ticket (Range).
- Sinon Bearer : charge l’asset, vérifie le workspace, sert le fichier local.

MIME : `asset.mime_type` ou `application/octet-stream`.

---

## Webhooks

### `POST /v1/webhooks/{provider}`

Pas de Bearer. Si `WEBHOOK_SECRET` est défini, l’en-tête `x-webhook-secret` doit correspondre, sinon 401 `Webhook non signé.`

Corps : JSON libre. `event_id` ou `id` (défaut `anonymous`).

Avec clé service : insertion `webhook_events` ; doublon → `{ "ok": true, "duplicate": true }`. Si `job_id` ou `task_id` est présent, met à jour `provider_jobs` (`status` défaut `processing`).

Réponse : `{ "ok": true, "provider": "…", "event_id": "…" }`.

---

## Éditeur

Sans `SUPABASE_SECRET_KEY`, un échec Storage ou un schéma éditeur absent peut retomber sur `STORAGE_DIR/editor-state`. Avec clé service, un échec d’upload Storage est une erreur. Détail : [ARCHITECTURE.md](ARCHITECTURE.md).

### `POST /v1/editor/uploads`

`multipart/form-data` : champ `file` (requis), champ `kind` (`media` par défaut ; `audio` / `image` / `video` contraignent le type sniffé).

Le type réel vient des premiers octets (`sniff_media`). Extensions : jpg, png, webp, wav, ogg, mp3, aac, m4a, mp4, webm.

Limites : 15 Mio image ou audio, 80 Mio sinon.

Réponse :

```json
{
  "upload_id": "uuid",
  "kind": "video",
  "mime": "video/mp4",
  "filename": "clip.mp4",
  "size": 1234
}
```

### `GET /v1/editor/uploads/{id}/url`

Storage : `{ "url": "<signed>", "expires_in": 180 }`.

Repli disque : `{ "url": "/v1/editor/uploads/{id}/file?ticket=…", "expires_in": 180, "file": true }`.

### `GET /v1/editor/uploads/{id}/file`

Ticket ou Bearer. Disque local : flux Range. Storage : redirection 307 vers une URL signée 60 s.

### `POST /v1/editor/docs`

Corps : `{ "key": "…", "document": { } }`. La clé est filtrée (`[A-Za-z0-9_-]`, max 80). Upsert `editor_docs` par workspace + clé.

Réponse : `{ "ok": true }`.

### `GET /v1/editor/docs/{key}`

Réponse : le JSON `document`. 404 `Montage introuvable.`

### `POST /v1/editor/exports`

Corps :

| Champ | Type | Notes |
| --- | --- | --- |
| `generation_id` | uuid | optionnel, doit appartenir au workspace |
| `project_id` | uuid | optionnel |
| `timeline` | `TimelineExport` | au moins un clip |

`TimelineExport` (`backend/crates/media/src/edit/types.rs`) :

- `ratio` défaut `9:16` ; aussi `16:9`, `1:1`, `4:5`
- `resolution` défaut `1080p` ; `720p` sinon
- `fps` défaut `30`
- `duration`, `assets[]` (`id`, `kind`, `asset_id`, `upload_id`), `tracks[]` (`kind`, `hidden`, `muted`, `clips[]`)

Clip : `id`, `asset_id`, `start`, `in_point`, `out_point`, `speed`, `volume`, `opacity`, `fade_in`, `fade_out`, `scale`, `brightness`, `contrast`, `saturation`, `blur`, `transition`, `transition_duration`, `loop_audio`, `text`, `style` (police, taille, couleurs, position).

Un seul export actif par utilisateur. Doublon → `{ "job_id", "status", "duplicate": true }`.

Réponse normale : `{ "job_id": "uuid", "status": "queued", "duplicate": false }`.

Sans clé service, l’API peut exécuter l’export elle-même.

### `GET /v1/editor/exports/{id}`

Réponse :

```json
{
  "job_id": "uuid",
  "status": "queued",
  "progress": 0,
  "elapsed_ms": 0,
  "error": null,
  "asset_id": null,
  "duration_seconds": null
}
```

Statuts observés : `queued`, `running`, `cancel_requested`, `completed`, `failed`, `cancelled`.

### `POST /v1/editor/exports/{id}/cancel`

Si déjà `completed` / `failed` / `cancelled` : `{ "ok": true, "status": "<actuel>" }`.

`queued` → `cancelled`. Sinon → `cancel_requested`.

### `POST /v1/editor/exports/{id}/retry`

Uniquement si `status` = `failed` et `attempts` < `max_attempts` (2). Relance `start_export` avec la timeline du job.

### `GET /v1/editor/exports/{id}/url`

Export non terminé → 400 `Export pas encore prêt.`

Fichier local présent : `{ "url": null, "file": true }` (le client lit `/file`).

Sinon : `{ "url": "<signed>", "expires_in": 180 }`.

### `GET /v1/editor/exports/{id}/file`

Bearer requis. Fichier local : flux MP4 Range. Sinon redirection 307 vers URL signée 60 s.

---

## Client frontend

Appels typiques : `frontend/src/lib/api.ts` (`api`, `mediaUrl`) et `frontend/src/lib/editor/api.ts` (upload multipart, blobs autorisés).

Routes présentes côté API et non appelées par l’UI actuelle : `POST /v1/story/preview`, `PATCH /v1/generations/{id}/shots/{shot_id}`, `POST /v1/generations/{id}/edit`, `POST /v1/webhooks/{provider}`.

---

## Client iOS

Le client natif parle à la même API HTTP que le web. URLSession n’envoie pas d’en-tête `Origin` ; CORS navigateur ne s’applique pas. Les JWT restent uniquement dans `Authorization: Bearer`. Les erreurs restent du texte brut, pas un objet JSON.

Base simulateur : `http://127.0.0.1:8080` (`API_BIND` par défaut `127.0.0.1:8080`).

Auth : jeton d’accès Supabase Auth, en-tête `Authorization: Bearer <access_token>`. `GET /health` n’exige pas de jeton.

Dates : chaînes ISO-8601 (`chrono`).

### Endpoints utiles

| Méthode | Chemin | Auth | Réponse |
| --- | --- | --- | --- |
| `GET` | `/health` | non | texte `ok` |
| `GET` | `/v1/me` | Bearer | `{ user_id, email, display_name, workspace_id, credits }` (`credits` : f64) |
| `GET` | `/v1/credits` | Bearer | `CreditEntry[]` |
| `GET` | `/v1/projects` | Bearer | `Project[]` |
| `POST` | `/v1/ask` | Bearer | `{ reply, tools, actions, suggestions }` |

`POST /v1/ask` : assistant studio existant, pas un LLM général. Corps `{ messages: [{ role, content }], locale?: "fr"\|"en", model?, mode?, attachments?, pipeline?, theme? }`. Sans jeton → 401 `Token manquant.`

Sans `Authorization`, les routes `/v1/*` ci-dessus répondent 401 en texte brut.
