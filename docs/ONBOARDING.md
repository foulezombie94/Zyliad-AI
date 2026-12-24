# Onboarding développeur

Parcours pour un nouveau développeur. Installation pas à pas : [INSTALL.md](INSTALL.md). Comportement produit : [PRODUCT.md](PRODUCT.md). Structure technique : [ARCHITECTURE.md](ARCHITECTURE.md).

## Jour 1 — faire tourner le studio

1. Lire le [README racine](../README.md).
2. Installer Node, pnpm, Rust, FFmpeg et ffprobe. Sur Windows, vérifier PowerShell, `System.Speech`, `georgia.ttf` et `Arial`.
3. Copier `.env.example` vers `backend/.env` et `frontend/.env.local`. Remplir les placeholders Supabase. Ne pas coller de secrets dans un ticket ou un commit.
4. Exécuter `backend/supabase/editor_schema.sql` sur le projet. Vérifier que les tables métier existent déjà (elles ne sont pas dans le dépôt).
5. `pnpm install` dans `frontend/`.
6. Lancer API, frontend, et worker si `SUPABASE_SECRET_KEY` est définie.
7. Ouvrir [http://localhost:3000](http://localhost:3000), créer un compte, lancer une production courte.
8. Lancer `cargo test` dans `backend/` et `pnpm lint` dans `frontend/`.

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
| SQL éditeur | `backend/supabase/editor_schema.sql` |
| Client API frontend | `frontend/src/lib/api.ts` |
| Session | `frontend/src/lib/supabase/`, `frontend/src/proxy.ts` |
| Catalogue modèles UI | `frontend/src/lib/pipeline-models.ts` |
| Pages studio | `frontend/src/app/studio/` |

## Règles utiles

- Documentation et UI : français par défaut, anglais disponible (`zyliad-locale`).
- Ne pas inventer de provider : le runtime suit les clés d’environnement, pas le picker UI.
- Ne pas traiter R2 comme stockage actif : les générations écrivent en local.
- `SUPABASE_SECRET_KEY` change le mode d’exécution (API seule vs worker + bucket `editor`).
- Les sélecteurs de modèles ne sont pas tous branchés. Un changement d’UI dans `pipeline-models.ts` n’ajoute pas un provider Rust.

## Premier film de bout en bout

1. `/studio/production` : prompt ≥ 12 caractères, format `vertical` / `horizontal` / `square`, durée 18/24/30/48/60 côté UI (défaut API 30).
2. L’API crée le projet, réserve 24 crédits, enfile ou lance la génération.
3. Page `/studio/projects/[id]` : SSE / polling, annulation, réassemblage, régénération d’un plan.
4. Le MP4 final est un asset local servi par l’API.

Autres entrées : `/studio/ask`, `/studio/video`, `/studio/series`, `/studio/characters`, `/studio/content`, `/studio/edit`.

## Ce qui n’est pas dans le dépôt

- Schéma SQL complet hors éditeur
- Attribution initiale des crédits
- Paiement / Stripe
- Providers image cloud, Whisper, Claude, DeepSeek, Seedance, etc.

Si une génération échoue faute de table ou de crédits, le problème est souvent le projet Supabase, pas le frontend.

## Qualité avant de modifier

- Backend : `cargo test` (FFmpeg requis pour les tests média)
- Frontend : `pnpm lint` ; pas de tests automatisés déclarés
- Après un changement éditeur : vérifier upload, sauvegarde de document, export, avec et sans `SUPABASE_SECRET_KEY` si vous touchez au stockage
