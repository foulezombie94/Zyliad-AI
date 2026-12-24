# Zyliad AI

Studio de production vidéo : un prompt devient un film (durée par défaut 30 secondes). L’interface est en français et en anglais.

## Stack

- Frontend : Next.js 16, TypeScript, Tailwind
- Backend : Rust, Axum (`zyliad-api`) et worker (`zyliad-worker`)
- Base, auth et (avec clé service) stockage éditeur : Supabase
- Média : FFmpeg et ffprobe
- Temps réel : SSE sur la progression des générations

Sans clés IA, le backend produit quand même un film local : scénario, plans FFmpeg, voix Windows, mixage et export. Les fichiers de génération restent sur disque (`STORAGE_DIR`).

Les sélecteurs de modèles de l’UI (Nano Banana, Veo 3.1, Claude, Whisper, etc.) ne sont **pas tous branchés** sur les providers runtime. Le runtime choisit les providers d’après les variables d’environnement. Détail dans [docs/PRODUCT.md](docs/PRODUCT.md) et [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Prérequis

- **Node.js** : la CI GitHub Actions utilise **Node.js 22**. Node.js 20 ou plus récent peut fonctionner en local. Le frontend déclare `pnpm@12.26.0`.
- **Rust** stable (`rustc` / `cargo`), édition 2021
- **FFmpeg** et **ffprobe** dans le `PATH` (ou un chemin via `FFMPEG_PATH` ; ffprobe est cherché à côté de ffmpeg)
- Un projet **Supabase** avec Auth activée. Le schéma est versionné dans le dépôt :
  - `backend/supabase/core_schema.sql` — tables métier, RLS, trigger `handle_new_user` (profil, workspace, 120 crédits d’inscription), buckets `zyliad-media` / `zyliad-exports`
  - `backend/supabase/editor_schema.sql` — tables éditeur, RPC de claim, bucket `editor`
- **Windows** (pipeline local actuel) :
  - voix de secours : PowerShell + `System.Speech` (`WindowsTts`)
  - textes des plans et portraits : police `C:/Windows/Fonts/georgia.ttf`
  - sous-titres de l’éditeur : police par défaut `Arial`

Vérifications rapides :

```powershell
node -v
pnpm -v
rustc --version
ffmpeg -version
ffprobe -version
```

## Installation locale

Depuis la racine du dépôt. Parcours détaillé : [docs/INSTALL.md](docs/INSTALL.md). Ordre SQL et dictionnaire : [docs/MIGRATIONS.md](docs/MIGRATIONS.md) et [docs/DATABASE.md](docs/DATABASE.md).

1. Créer un projet Supabase **neuf**, avec Auth e-mail / mot de passe. Copier l’URL du projet et la clé publiable. Ne jamais coller de secrets dans un commit ou un ticket.

2. Copier l’exemple d’environnement (placeholders uniquement, aucun secret réel) :

```powershell
Copy-Item .env.example backend\.env
Copy-Item .env.example frontend\.env.local
```

Sous macOS / Linux :

```bash
cp .env.example backend/.env
cp .env.example frontend/.env.local
```

3. Renseigner au minimum, dans les deux fichiers copiés :

- `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_API_URL=http://localhost:8080`

`SUPABASE_SECRET_KEY` est optionnelle en local. Sans elle, l’API traite les générations elle-même et l’éditeur peut retomber sur le disque. Avec elle, le worker prend les jobs, et l’éditeur utilise le bucket Storage `editor`.

Ne commitez jamais `backend/.env` ni `frontend/.env.local`.

4. Dans le SQL Editor du projet Supabase, appliquer le schéma **dans cet ordre** :

   1. coller et exécuter `backend/supabase/core_schema.sql`
   2. coller et exécuter `backend/supabase/editor_schema.sql`

   Les deux scripts sont réexécutables. `editor_schema.sql` référence `public.workspaces` et `is_workspace_member` : il faut donc appliquer le schéma métier d’abord. Après inscription, le trigger `on_auth_user_created` appelle `handle_new_user`, qui crée le profil, le workspace personnel et une ligne `credit_ledger` de **120** crédits.

5. Installer le frontend :

```powershell
cd frontend
pnpm install
```

## Lancer

Trois processus, chacun dans un terminal. L’API et le worker se lancent depuis `backend/` pour charger `backend/.env`. Exploitation locale : [docs/OPERATIONS.md](docs/OPERATIONS.md).

**API** (port 8080 par défaut) :

```powershell
cd backend
cargo run -p zyliad-api
```

**Frontend** (port 3000) :

```powershell
cd frontend
pnpm dev
```

**Worker** (nécessaire dès que `SUPABASE_SECRET_KEY` est renseignée ; sinon il attend la clé et journalise un avertissement) :

```powershell
cd backend
cargo run -p zyliad-worker
```

Ouvrir [http://localhost:3000](http://localhost:3000). Créer un compte (`/signup`) ou se connecter (`/login`), puis utiliser `/studio`. Un compte créé après application de `core_schema.sql` reçoit 120 crédits.

Contrôle API : [http://localhost:8080/health](http://localhost:8080/health) doit répondre `ok`.

## Tests

Détail et CI : [docs/TESTING.md](docs/TESTING.md).

Backend (les tests média appellent `ffmpeg` ; FFmpeg doit être disponible) :

```powershell
cd backend
cargo test
```

Frontend — lint, puis smoke Playwright (pages publiques `/` et `/login`) :

```powershell
cd frontend
pnpm lint
pnpm exec playwright install chromium
pnpm build
pnpm test:e2e
```

`pnpm test:e2e` lance `playwright test`. Les specs sont dans `frontend/e2e/`.

## Documentation

- [docs/INSTALL.md](docs/INSTALL.md) — installation détaillée, variables, SQL, dépannage
- [docs/ONBOARDING.md](docs/ONBOARDING.md) — parcours d’un nouveau développeur
- [docs/PRODUCT.md](docs/PRODUCT.md) — ce que le produit fait vraiment
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — API, worker, stockage, providers
- [docs/DATABASE.md](docs/DATABASE.md) — dictionnaire du schéma Supabase
- [docs/MIGRATIONS.md](docs/MIGRATIONS.md) — fichiers SQL et ordre d’application
- [docs/TESTING.md](docs/TESTING.md) — tests locaux et CI
- [docs/OPERATIONS.md](docs/OPERATIONS.md) — processus, healthcheck, stockage, jobs
- [docs/RUNBOOKS.md](docs/RUNBOOKS.md) — procédures en cas d’incident
- [docs/DEPLOY.md](docs/DEPLOY.md) — ce qu’il faudra pour un premier hébergement (aucun hôte n’est choisi dans ce dépôt)
- [docs/ROLLBACK.md](docs/ROLLBACK.md) — revenir à un commit, sans restaurer les données
- [docs/RESTORE.md](docs/RESTORE.md) — sauvegarde / restauration `STORAGE_DIR` et Supabase
- [docs/API.md](docs/API.md) — carte des routes `/v1`
- [docs/CODEMAP.md](docs/CODEMAP.md) — où trouver chaque responsabilité dans le code
- [CONTRIBUTING.md](CONTRIBUTING.md) — organisation du dépôt et vérifications
- [frontend/README.md](frontend/README.md) — scripts frontend

## Variables utiles

Voir `.env.example`. Noms lus par le code :

- Auth / API : `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `API_BIND`, `CORS_ORIGIN`
- Frontend : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_API_URL`
- Média : `STORAGE_DIR`, `FFMPEG_PATH`
- Providers runtime : `OPENAI_API_KEY`, `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, `KLING_API_KEY`, `VEO_API_KEY`
- Webhooks : `WEBHOOK_SECRET` (en-tête `x-webhook-secret`)
- R2 : `R2_ACCOUNT_ID`, `R2_ACCESS_KEY`, `R2_SECRET_KEY`, `R2_BUCKET` — lus par la config, stockage R2 non branché ; les générations écrivent en local
