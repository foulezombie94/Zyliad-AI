# Architecture

Zyliad AI est un studio Next.js qui parle à une API Axum. L’auth et les données métier passent par Supabase. Le rendu média passe par FFmpeg. La progression d’une génération est poussée en SSE.

## Vue d’ensemble

```
Navigateur (Next.js, :3000)
    |  cookies session Supabase
    |  Authorization: Bearer <access_token>
    v
API Axum zyliad-api (:8080)
    |  REST PostgREST + Auth Supabase
    |  fichiers génération : STORAGE_DIR (local)
    |  éditeur : bucket "editor" OU disque editor-state
    v
Supabase (auth, tables, storage)

Worker zyliad-worker
    |  uniquement si SUPABASE_SECRET_KEY est définie
    |  jobs de génération + exports éditeur + reconciler
```

Crates Rust (`backend/`) :

- `zyliad-api` — HTTP, SSE, éditeur, Ask, séries, personnages
- `zyliad-worker` — file `jobs`, exports éditeur, réconciliation
- `zyliad-core` — config, client Supabase, crédits, modération, modèles
- `zyliad-story` — brief, scénario, storyboard, plan de production
- `zyliad-providers` — LLM, image, vidéo, TTS, lipsync
- `zyliad-media` — FFmpeg, pipeline de génération, stockage local, export éditeur

## Frontend

- App Router sous `frontend/src/app`
- Session : `@supabase/ssr` ; `frontend/src/proxy.ts` rafraîchit la session et protège les routes hors `/`, `/login`, `/signup`, `/auth`
- Appels API : `frontend/src/lib/api.ts` vers `NEXT_PUBLIC_API_URL`
- Studio : Ask, production, vidéo, séries, personnages, contenu, crédits, éditeur (`/studio/edit`)

L’UI affiche des catalogues de modèles (`frontend/src/lib/pipeline-models.ts`). Ces identifiants peuvent être enregistrés dans `production_plan` (`image_model`, `video_model`). Ils ne sélectionnent pas le provider runtime.

## API

Point d’entrée : `backend/api/src/main.rs`. CORS limité à `CORS_ORIGIN`. Taille max de corps : 80 Mio. Un poller d’exports éditeur tourne dans le processus API.

Authentification des routes métier : en-tête `Authorization: Bearer`, puis `GET /auth/v1/user` avec la clé publishable. Le workspace est celui dont l’utilisateur est `owner_id`, sinon le premier `workspace_members`.

Groupes de routes principaux :

- Santé : `GET /health`
- Compte : `GET /v1/me`, crédits, notifications
- Projets et générations, SSE ` /v1/generations/{id}/events`
- Ask : `POST /v1/ask`
- Personnages, séries, épisodes
- Fichiers : `GET /v1/assets/{id}/file` et playback (tickets)
- Webhooks : `POST /v1/webhooks/{provider}`
- Éditeur : uploads, documents, exports

Modération des prompts : longueur 12–4000, liste de termes bloqués, motifs d’injection (`backend/crates/core/src/moderation.rs`).

## API ou worker selon `SUPABASE_SECRET_KEY`

`Supabase::service_token()` renvoie la clé secrète si elle est non vide.

**Clé absente**

- `spawn_or_defer` lance la génération dans l’API, avec le jeton utilisateur
- le worker n’a pas de jeton service : il attend et journalise que l’API traite déjà les générations en local
- l’API tente d’abord Storage / les tables éditeur avec le jeton utilisateur
- repli disque `STORAGE_DIR/editor-state` si l’upload Storage échoue, ou si le schéma éditeur est absent (`missing_schema`)
- le poller `process_available_jobs` ne claim rien sans jeton service ; l’API claim alors le job via `claim_own_editor_export_job` et lance l’export

**Clé présente**

- l’API enfile le job (`jobs`) et ne lance pas la génération
- le worker claim un job `queued`, exécute `generation.run`, `generation.reassemble` ou `shot.regenerate`
- le reconciler interroge les `provider_jobs` vidéo, relance les jobs bloqués (> 15 min) et échoue les générations trop longues (> 20 min)
- l’éditeur utilise le bucket Storage `editor` ; un échec d’upload n’est plus rattrapé par le disque
- worker et poller API peuvent tous deux appeler `claim_editor_export_job` (réservé au `service_role`)

## Pipeline de génération

`zyliad_media::pipeline::run_generation` :

1. Charge génération + projet
2. Construit le package narratif (`build_package`) via le LLM configuré, avec repli `local_story` si le LLM échoue
3. Pour chaque plan : appel image, appel vidéo, **puis rendu FFmpeg du plan** (`render_shot_clip`), TTS, assemblage
4. Concatène, mixe voix et musique, écrit l’asset final en local
5. Capture les crédits réservés

Les providers image/vidéo sont appelés, mais le clip livré est le rendu FFmpeg local (fond coloré + `drawtext`). Le résultat de `video.generate` n’est pas téléchargé pour remplacer ce clip. Le reconciler peut mettre à jour le statut d’un `provider_job` distant ; il n’injecte pas le média distant dans le film.

Stockage génération : `LocalStorage` uniquement (`storage_provider` = `local`). `LocalStorage::r2_configured` n’est appelé nulle part.

## Providers runtime

Choix dans `backend/crates/providers/src/router.rs` et `registry.rs` :

| Étape | Condition | Implémentation |
| --- | --- | --- |
| LLM | `OPENAI_API_KEY` | OpenAI |
| LLM | sinon `GEMINI_API_KEY` | Gemini |
| LLM | sinon | `LocalLlm` (erreur ; le story engine local prend le relais) |
| Image | toujours | `LocalImageProvider` (renvoie le prompt) |
| Vidéo | `KLING_API_KEY` | Kling `text2video` |
| Vidéo | sinon `VEO_API_KEY` | Veo predictLongRunning |
| Vidéo | sinon | `LocalVideoProvider` |
| TTS | `ELEVENLABS_API_KEY` | ElevenLabs |
| TTS | sinon | Windows `System.Speech` |
| Lipsync | toujours | `LocalLipSync` (aligne le dialogue sur le plan, pas de visèmes) |

Les listes UI (Claude, DeepSeek, Nano Banana, Seedream, GPT Image, Wan, Grok Imagine, Seedance, HappyHorse, Whisper, audio natif, etc.) ne sont pas ces providers. Ask enregistre le pipeline choisi dans le texte de réponse ; la génération Ask pose `image_model: None`.

## Crédits

`credit_ledger` : le solde est le `balance_after` de l’entrée la plus récente.

- Génération : refus si solde < 24, puis `reserve` de 24
- Succès : `capture` (montant réel = réservé) et éventuellement `refund` / `adjustment`
- Échec / annulation : `refund_reservation`

Pas d’intégration Stripe dans le backend. À l’inscription, `handle_new_user` (défini dans `backend/supabase/core_schema.sql`) crée le profil, le workspace et un grant de 120 crédits. L’UI sait aussi libeller `purchase` / `topup`, mais aucun checkout n’écrit ces lignes aujourd’hui.

## Éditeur

UI : timeline (vidéo, image, voix, musique, sous-titres), preview, export 720p/1080p.

Backend :

- `POST /v1/editor/uploads` — sniff du média, limites 80 Mio vidéo / 15 Mio image ou audio
- documents JSON ` /v1/editor/docs`
- jobs `editor_export_jobs`, rendu `render_timeline`

Deux stockages :

- **Génération** : toujours disque `STORAGE_DIR`
- **Éditeur** : bucket Supabase `editor` si l’upload Storage réussit. Schéma éditeur absent (`missing_schema`) → métadonnées / docs / jobs sous `STORAGE_DIR/editor-state`. Échec d’upload Storage : repli disque seulement sans clé service ; avec clé service, c’est une erreur.

## SSE et lecture média

Le client obtient un ticket (`/events-ticket`) puis s’abonne aux événements de génération. Les assets se lisent via playback / fichier, avec support Range (`http_range_stream`).

## Fichiers et polices

Plans et portraits : FFmpeg `drawtext` avec `C:/Windows/Fonts/georgia.ttf`. Export éditeur : sous-titres ASS, police par défaut `Arial`.
