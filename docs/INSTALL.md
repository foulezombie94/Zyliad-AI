# Installation locale

Guide pour faire tourner Zyliad AI sur une machine de développement. Vue d’ensemble courte : [README racine](../README.md).

## Prérequis

| Outil | Rôle |
| --- | --- |
| Node.js 20+ | Frontend Next.js 16 |
| pnpm | Dépendances frontend (`packageManager`: `pnpm@12.26.0`) |
| Rust stable + Cargo | API et worker (`edition = "2021"`) |
| FFmpeg | Rendu des plans, mixage, portraits, export éditeur |
| ffprobe | Durée d’une musique importée, métadonnées média |
| Projet Supabase | Auth, tables métier, et bucket `editor` après SQL |
| Windows | TTS `System.Speech` et polices `georgia.ttf` / `Arial` |

FFmpeg et ffprobe doivent être joignables. `FFMPEG_PATH` vaut `ffmpeg` par défaut. Si ce chemin se termine par `ffmpeg` ou `ffmpeg.exe`, le code cherche `ffprobe` / `ffprobe.exe` dans le même dossier.

### Notes Windows

- La voix locale lance `powershell` et `System.Speech.Synthesis.SpeechSynthesizer`. Sans ElevenLabs, une génération a besoin de ce TTS.
- Les plans FFmpeg et les portraits de personnages utilisent `C:/Windows/Fonts/georgia.ttf`.
- L’éditeur initialise les sous-titres avec la police `Arial`.
- Copier les fichiers d’environnement avec `Copy-Item` (PowerShell) plutôt que `cp` si vous n’êtes pas dans un shell Unix.

Le pipeline média actuel est écrit pour ces chemins Windows. Un autre OS n’est pas documenté comme cible supportée par le code.

## Fichiers d’environnement

À la racine, `.env.example` liste les variables. Copier vers les deux emplacements attendus :

```powershell
Copy-Item .env.example backend\.env
Copy-Item .env.example frontend\.env.local
```

```bash
cp .env.example backend/.env
cp .env.example frontend/.env.local
```

L’API et le worker chargent, dans l’ordre : `.env`, puis `backend/.env`, puis le `.env` trouvé par dotenv. Lancer `cargo run` depuis `backend/` pour que `backend/.env` soit pris en compte.

Le frontend lit `frontend/.env.local`. Les variables `NEXT_PUBLIC_*` sont exposées au navigateur : n’y mettez pas `SUPABASE_SECRET_KEY`.

Renseigner les placeholders Supabase du projet réel. Ne copiez pas de secrets depuis un `.env` déjà présent vers la documentation ou un commit.

### Variables lues par le backend

Définies dans `backend/crates/core/src/config.rs` :

| Variable | Défaut | Usage |
| --- | --- | --- |
| `SUPABASE_URL` | repli `NEXT_PUBLIC_SUPABASE_URL`, puis une URL compilée | Client Supabase |
| `SUPABASE_PUBLISHABLE_KEY` | repli `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, puis une clé compilée | Client Supabase |
| `SUPABASE_SECRET_KEY` | absente | Jeton service : worker, webhooks persistés, bucket éditeur |
| `API_BIND` | `0.0.0.0:8080` | Écoute de l’API |
| `STORAGE_DIR` | `./storage` | Fichiers de génération (et repli disque éditeur) |
| `FFMPEG_PATH` | `ffmpeg` | Binaire FFmpeg |
| `CORS_ORIGIN` | `http://localhost:3000` | Origine CORS |
| `OPENAI_API_KEY` | absente | LLM OpenAI (`gpt-4.1-mini`) |
| `GEMINI_API_KEY` | absente | LLM Gemini si OpenAI absent |
| `ELEVENLABS_API_KEY` | absente | TTS ElevenLabs ; sinon TTS Windows |
| `KLING_API_KEY` | absente | Provider vidéo Kling |
| `VEO_API_KEY` | absente | Provider vidéo Veo si Kling absent |
| `WEBHOOK_SECRET` | absente | Contrôle de `x-webhook-secret` |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY`, `R2_SECRET_KEY`, `R2_BUCKET` | absentes | Lus, stockage R2 non utilisé par le pipeline |

Le code lit `R2_ACCESS_KEY` et `R2_SECRET_KEY`. `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` ne sont pas lus.

### Variables lues par le frontend

| Variable | Usage |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Client Supabase navigateur, serveur et proxy de session |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Idem |
| `NEXT_PUBLIC_API_URL` | Base des appels API (`frontend/src/lib/api.ts`) |

### Variables non lues

`DATABASE_URL`, `ANTHROPIC_API_KEY`, `STRIPE_SECRET_KEY`, `SENTRY_DSN` ne sont pas lues par le code actuel. Elles peuvent rester commentées dans `.env.example`.

## SQL

1. Ouvrir le SQL Editor du projet Supabase.
2. Exécuter `backend/supabase/editor_schema.sql`.

Ce script crée `editor_uploads`, `editor_docs`, `editor_export_jobs`, les policies RLS, les fonctions `claim_editor_export_job` / `claim_own_editor_export_job`, et le bucket privé `editor` (limite 80 Mio). Il est prévu pour être réexécuté.

Il référence `public.workspaces` et `is_workspace_member`. Ces objets, ainsi que les tables utilisées par l’API (`profiles`, `projects`, `generations`, `assets`, `credit_ledger`, `jobs`, `characters`, `series`, `episodes`, `notifications`, `provider_jobs`, `webhook_events`, `timelines`, `outbox_events`, etc.), doivent déjà exister. Leur SQL n’est pas dans ce dépôt.

Sans ce SQL, l’API peut encore retomber sur `STORAGE_DIR/editor-state` lorsque PostgREST signale que les tables éditeur manquent. Avec `SUPABASE_SECRET_KEY`, un échec d’upload vers le bucket `editor` n’est plus rattrapé par le disque : le bucket et les policies du script doivent alors être en place.

## Démarrer les services

Installer le frontend une fois :

```powershell
cd frontend
pnpm install
```

Puis, dans des terminaux séparés :

```powershell
cd backend
cargo run -p zyliad-api
```

```powershell
cd frontend
pnpm dev
```

```powershell
cd backend
cargo run -p zyliad-worker
```

- API : `http://localhost:8080` (`GET /health` → `ok`)
- UI : [http://localhost:3000](http://localhost:3000)

Sans `SUPABASE_SECRET_KEY`, l’API lance elle-même `run_generation` / réassemblage / régénération de plan, et peut exécuter les exports éditeur. Le worker journalise que la clé service manque et attend. Avec la clé, l’API se contente d’enfiler le job ; le worker l’exécute. Dans ce mode, le worker doit tourner, sinon les générations restent en file.

Les fichiers générés vont dans `STORAGE_DIR` (relatif au répertoire de lancement, donc en pratique `backend/storage` si vous démarrez depuis `backend/`).

## Compte et premier film

1. Ouvrir `/signup` ou `/login` (e-mail + mot de passe Supabase).
2. Aller sur `/studio`.
3. Lancer une production (`/studio/production`) avec un prompt d’au moins 12 caractères.
4. Suivre la progression sur la page projet. Une génération réserve 24 crédits.

Le solde vient de `credit_ledger`. L’attribution initiale des crédits n’est pas faite par le code de ce dépôt.

## Tests

```powershell
cd backend
cargo test
```

Les tests du crate `zyliad-media` (rendu de timeline) invoquent `ffmpeg`. Les tests unitaires API couvrent notamment le fallback disque éditeur et le streaming HTTP Range.

```powershell
cd frontend
pnpm lint
```

Il n’y a pas de script `test` frontend.

## Dépannage rapide

- **Frontend sans session / erreur Supabase** : `frontend/.env.local` manquant ou `NEXT_PUBLIC_*` vides.
- **CORS** : `CORS_ORIGIN` doit correspondre à l’origine du frontend (`http://localhost:3000`).
- **Génération bloquée en file** : `SUPABASE_SECRET_KEY` renseignée mais worker arrêté.
- **Échec TTS** : pas de clé ElevenLabs et `System.Speech` indisponible.
- **Échec drawtext / portrait** : `georgia.ttf` absent du chemin Windows attendu.
- **Musique refusée** : ffprobe introuvable, format hors MP3/WAV/M4A/AAC/OGG, fichier > 15 Mo ou durée > 10 minutes.
- **Crédits insuffisants** : le solde du workspace est inférieur à 24.
