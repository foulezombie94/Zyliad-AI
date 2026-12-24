# Onboarding développeur

Parcours pour un nouveau développeur. Installation pas à pas : [INSTALL.md](INSTALL.md). Comportement produit : [PRODUCT.md](PRODUCT.md). Structure technique : [ARCHITECTURE.md](ARCHITECTURE.md). Schéma : [DATABASE.md](DATABASE.md) et [MIGRATIONS.md](MIGRATIONS.md). Tests : [TESTING.md](TESTING.md).

## Jour 1 — faire tourner le studio

1. Lire le [README racine](../README.md).
2. Installer Node.js, pnpm, Rust, FFmpeg et ffprobe. La CI utilise **Node.js 22** ; Node.js 20 ou plus récent peut fonctionner en local. Sur Windows, vérifier PowerShell, `System.Speech`, `georgia.ttf` et `Arial`.
3. Créer un projet Supabase neuf avec Auth e-mail / mot de passe.
4. Copier `.env.example` vers `backend/.env` et `frontend/.env.local`. Remplir les placeholders Supabase. Ne pas coller de secrets dans un ticket ou un commit.
5. Dans le SQL Editor, exécuter `backend/supabase/core_schema.sql`, **puis** `backend/supabase/editor_schema.sql`.
6. `pnpm install` dans `frontend/`.
7. Lancer API, frontend, et worker si `SUPABASE_SECRET_KEY` est définie.
8. Ouvrir [http://localhost:3000](http://localhost:3000), créer un compte, vérifier le solde de 120 crédits, lancer une production courte.
9. Lancer `cargo test` dans `backend/`, puis `pnpm lint` et `pnpm test:e2e` dans `frontend/` (après `pnpm exec playwright install chromium` et `pnpm build`).

Sans clés IA, le film local doit quand même se terminer : plans FFmpeg, voix Windows, MP4 dans `STORAGE_DIR`.

## Où lire le code

| Sujet | Emplacement |
| --- | --- |
| Config / env | `backend/crates/core/src/config.rs` |
| Routes HTTP | `backend/api/src/routes.rs` |
| Choix API vs worker | `spawn_or_defer` dans `routes.rs`, `backend/worker/src/main.rs` |
| Pipeline film | `backend/crates/media/src/pipeline.rs` |
| Providers | `backend/crates/providers/src/router.rs`, `registry.rs` |
| Crédits | `backend/crates/core/src/credits.rs` |
| Éditeur API | `backend/api/src/editor/` |
| Export timeline | `backend/crates/media/src/edit/`, `editor_export/` |
| SQL métier | `backend/supabase/core_schema.sql` |
| SQL éditeur | `backend/supabase/editor_schema.sql` |
| Client API frontend | `frontend/src/lib/api.ts` |
| Session | `frontend/src/lib/supabase/`, `frontend/src/proxy.ts` |
| Catalogue modèles UI | `frontend/src/lib/pipeline-models.ts` |
| Pages studio | `frontend/src/app/studio/` |
| Smoke Playwright | `frontend/e2e/`, `frontend/playwright.config.ts` |

## Règles utiles

- Documentation et UI : français par défaut, anglais disponible (`zyliad-locale`).
- Ne pas inventer de provider : le runtime suit les clés d’environnement, pas le picker UI.
- Ne pas traiter R2 comme stockage actif : les générations écrivent en local.
- `SUPABASE_SECRET_KEY` change le mode d’exécution (API seule vs worker + bucket `editor`).
- Les sélecteurs de modèles ne sont pas tous branchés. Un changement d’UI dans `pipeline-models.ts` n’ajoute pas un provider Rust.
- Appliquer toujours `core_schema.sql` avant `editor_schema.sql` sur un projet neuf.

## Premier film de bout en bout

1. `/studio/production` : prompt ≥ 12 caractères, format `vertical` / `horizontal` / `square`, durée 18/24/30/48/60 côté UI (défaut API 30).
2. L’API crée le projet, réserve 24 crédits, enfile ou lance la génération.
3. Page `/studio/projects/[id]` : SSE / polling, annulation, réassemblage, régénération d’un plan.
4. Le MP4 final est un asset local servi par l’API.

Autres entrées : `/studio/ask`, `/studio/video`, `/studio/series`, `/studio/characters`, `/studio/content`, `/studio/edit`.

## Ce qui n’est pas dans le dépôt

- Paiement / Stripe
- Providers image cloud, Whisper, Claude, DeepSeek, Seedance, etc.
- Runner de migrations (le SQL est dans le dépôt, l’application reste manuelle)
- Hôte de déploiement (voir [DEPLOY.md](DEPLOY.md) : aucun fournisseur n’est choisi)

Le schéma métier **est** dans le dépôt (`core_schema.sql`). L’attribution initiale de **120** crédits **est** dans `handle_new_user`. Si une génération échoue faute de table ou de crédits, vérifier d’abord que les deux fichiers SQL ont été appliqués dans l’ordre, puis le projet Supabase.

## Qualité avant de modifier

- Backend : `cargo test` (FFmpeg requis pour les tests média)
- Frontend : `pnpm lint` ; smoke Playwright via `pnpm test:e2e` (pages publiques)
- Après un changement éditeur : vérifier upload, sauvegarde de document, export, avec et sans `SUPABASE_SECRET_KEY` si vous touchez au stockage
- Exploitation et incidents : [OPERATIONS.md](OPERATIONS.md), [RUNBOOKS.md](RUNBOOKS.md)
