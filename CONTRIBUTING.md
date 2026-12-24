# Contribuer à Zyliad AI

Guide pour modifier le dépôt sans changer le comportement produit par accident. Installation : [README](README.md) et [docs/INSTALL.md](docs/INSTALL.md). Parcours développeur : [docs/ONBOARDING.md](docs/ONBOARDING.md). Carte HTTP : [docs/API.md](docs/API.md).

## Organisation du dépôt

| Chemin | Rôle |
| --- | --- |
| `frontend/` | Next.js 16, App Router, UI FR/EN |
| `backend/api/` | API Axum `zyliad-api` (`src/routes.rs` enregistre toutes les routes) |
| `backend/worker/` | Worker `zyliad-worker` (jobs, exports éditeur, réconciliation) |
| `backend/crates/core/` | Config, client Supabase, crédits, modération, modèles |
| `backend/crates/story/` | Brief, scénario, storyboard |
| `backend/crates/providers/` | LLM, image, vidéo, TTS, lipsync |
| `backend/crates/media/` | FFmpeg, pipeline, stockage local, export éditeur |
| `backend/supabase/` | SQL versionné (cœur, éditeur, contrôles RLS) |
| `docs/` | Architecture, produit, API, tests, exploitation |
| `scripts/` | Validation SQL statique et scan de secrets |
| `.github/workflows/ci.yml` | CI : Rust, frontend, SQL, Playwright public, audit |

Les tables métier hors éditeur existent sur le projet Supabase. Le SQL du dépôt ne recrée pas tout le schéma historique. Voir [docs/DATABASE.md](docs/DATABASE.md) et [docs/MIGRATIONS.md](docs/MIGRATIONS.md).

## Avant de modifier

1. Lire [docs/PRODUCT.md](docs/PRODUCT.md) pour le comportement réel, pas seulement l’UI.
2. Copier `.env.example` vers `backend/.env` et `frontend/.env.local`. Ne jamais committer ces fichiers.
3. Lancer l’API, le frontend, et le worker si `SUPABASE_SECRET_KEY` est définie.

Les sélecteurs de modèles de l’UI (`frontend/src/lib/pipeline-models.ts`) n’ajoutent pas de provider Rust. Le runtime suit les clés d’environnement. R2 est lu par la config et n’est pas le stockage actif des générations.

## Où toucher le code

- Routes HTTP : `backend/api/src/routes.rs`, puis le module concerné (`ask.rs`, `characters.rs`, `series.rs`, `editor/`, `sse.rs`).
- Client frontend : `frontend/src/lib/api.ts` et `frontend/src/lib/editor/api.ts`.
- Pages studio : `frontend/src/app/studio/`. Éviter de réécrire une grande page pour un changement local.
- Pipeline film : `backend/crates/media/src/pipeline.rs`.
- Choix API vs worker : `spawn_or_defer` dans `routes.rs` et `backend/worker/src/main.rs`.

Si vous ajoutez ou changez une route `/v1`, mettre à jour [docs/API.md](docs/API.md) dans le même changement.

## Qualité

Backend, depuis `backend/` :

```powershell
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
```

Les tests média appellent `ffmpeg`. Détail et exceptions : [docs/TESTING.md](docs/TESTING.md).

Frontend, depuis `frontend/` :

```powershell
pnpm install
pnpm exec tsc --noEmit
pnpm lint
pnpm build
```

Le lint ESLint est non bloquant en CI à cause d’erreurs `react-hooks/set-state-in-effect` déjà présentes. Le typecheck reste requis.

Smoke public :

```powershell
cd frontend
pnpm exec playwright install chromium
pnpm build
pnpm exec playwright test
```

SQL et secrets, depuis la racine :

```powershell
node scripts/validate-sql.mjs
node scripts/secret-scan.mjs
```

Ne jamais appliquer de SQL ni lancer de tests RLS contre le projet Supabase de production.

## Documentation

Les docs du dépôt sont en français. Garder le même ton : faits tirés du code, pas de providers inventés, pas d’URL de production fictive.

| Document | Contenu |
| --- | --- |
| [docs/API.md](docs/API.md) | Routes `/v1`, auth, corps, réponses |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | API, worker, stockage, providers |
| [docs/PRODUCT.md](docs/PRODUCT.md) | Parcours et limites produit |
| [docs/INSTALL.md](docs/INSTALL.md) | Installation et variables |
| [docs/TESTING.md](docs/TESTING.md) | Commandes locales et CI |
| [docs/DATABASE.md](docs/DATABASE.md) | Dictionnaire Supabase |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Ce qui manque pour un hébergement |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | Exploitation |
| [docs/RUNBOOKS.md](docs/RUNBOOKS.md) | Incidents |

## Pull requests

- Un changement = un comportement ou une doc clairement liée.
- Pas de secrets, pas de `.env`, pas de dumps de production.
- Décrire comment vérifier (commande, route, page).
- Ne pas élargir le scope : pas de refactor de grande page studio pour un correctif local.
- La CI doit rester verte sur fmt, clippy, tests Rust, typecheck et build frontend.

## Licence

Le dépôt est sous licence MIT. Voir [LICENSE](LICENSE).
