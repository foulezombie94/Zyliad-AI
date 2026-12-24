# Tests

Ce document décrit comment lancer les vérifications locales et ce que la CI GitHub Actions exécute. Aucun secret de production n’est requis. Ne jamais appliquer de SQL ni lancer de tests RLS contre le projet Supabase de production. Ne pas utiliser de comptes utilisateurs de production.

## Prérequis

- Rust (toolchain stable), `rustfmt`, Clippy et Cargo
- Node.js 22 et pnpm 12 (la CI utilise Node.js 22 ; Node.js 20+ peut fonctionner en local)
- FFmpeg dans le `PATH` pour les tests de rendu média
- Pour Playwright : Chromium via `pnpm exec playwright install chromium`

Les commandes backend se lancent depuis `backend/`. Les commandes frontend se lancent depuis `frontend/`. Les scripts SQL/secrets se lancent depuis la racine du dépôt.

## Backend

```bash
cd backend
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo build --release --workspace
cargo test --workspace
```

`cargo test --workspace` compile l’espace de travail Rust et exécute notamment :

- le parseur HTTP Range et le flux partiel
- la détection de schéma éditeur manquant
- le rendu FFmpeg 720p / 1080p (`renders_short_timeline_720p_and_1080p`)
- les tests d’intégration Axum (`tower::ServiceExt::oneshot`) : `GET /health` → 200, `GET /v1/me` sans jeton → 401
- les transitions de jobs worker (verrou périmé 15 min, retry, génération bloquée 20 min) sans base réelle
- le verrou éditeur périmé (12 min), aligné sur `claim_editor_export_job`

Les tests API construisent un `AppState` isolé (`http://127.0.0.1:9`). Ils n’appellent pas Supabase.

### FFmpeg

Le test `renders_short_timeline_720p_and_1080p` (crate `zyliad-media`) appelle `ffmpeg`. Ce test **échoue** si FFmpeg est absent.

Si FFmpeg n’est pas installé :

```bash
cd backend
cargo test --workspace -- --skip renders_short_timeline_720p_and_1080p
```

La CI installe FFmpeg sur `ubuntu-latest` et exécute le test de rendu.

## Frontend : TypeScript, lint, build

```bash
cd frontend
pnpm install
pnpm exec next typegen
pnpm exec tsc --noEmit
pnpm lint
```

`next typegen` génère `next-env.d.ts` et les types de routes dans `.next/types` (fichiers ignorés par git). `LayoutProps` n’existe qu’après cette génération, `next dev` ou `next build`. `tsc --noEmit` vérifie ensuite les types sans produire de fichiers.

Le lint ESLint reste non bloquant en CI : des erreurs `react-hooks/set-state-in-effect` préexistantes changeraient le rendu studio/éditeur si on les corrigeait ici.

Build de production, avec des valeurs publiques factices (aucun secret réel) :

```bash
cd frontend
# PowerShell
$env:NEXT_PUBLIC_SUPABASE_URL="https://example.supabase.co"
$env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="ci-dummy-publishable-key"
$env:NEXT_PUBLIC_API_URL="http://127.0.0.1:8080"
pnpm build
```

```bash
# bash
export NEXT_PUBLIC_SUPABASE_URL=https://example.supabase.co
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=ci-dummy-publishable-key
export NEXT_PUBLIC_API_URL=http://127.0.0.1:8080
pnpm build
```

## Playwright (pages publiques)

```bash
cd frontend
pnpm exec playwright install chromium
pnpm build
pnpm exec playwright test
```

Les smoke tests ouvrent `/` et `/login` sans identifiants. Ils ne parcourent pas le studio connecté.

Parcours authentifiés plus tard : fournir un projet Supabase jetable, des comptes de test dédiés (jamais la production), puis ajouter des specs qui se connectent via `/login`. Ne pas stocker ces comptes dans le dépôt.

## SQL statique et RLS

Validation statique (parse / objets requis), sans réseau :

```bash
node scripts/validate-sql.mjs
```

Le script vérifie `backend/supabase/core_schema.sql` et `editor_schema.sql` : tables, RLS, politiques `jobs`, `is_workspace_member` filtrant `user_id`, et `storage.foldername(storage.objects.name)` dans la politique storage éditeur.

`backend/supabase/rls_checks.sql` décrit les contrôles d’isolation à deux utilisateurs. **Ne pas l’exécuter en production.**

Job Postgres local optionnel (machine jetable uniquement, Docker requis) :

```bash
# Exemple : Postgres local vide, jamais l'URL de production
# docker run --rm -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:16
# Appliquer core_schema.sql puis editor_schema.sql sur CETTE instance seulement
# Les politiques RLS Supabase exigent auth.uid() et le schéma storage :
# un Postgres nu ne suffit pas pour les checks live. Utiliser une stack
# Supabase locale jetable si vous devez exécuter rls_checks.sql.
```

La CI n’a pas de job Postgres live : Docker n’est pas requis, et aucun SQL n’est appliqué à un projet hébergé.

## Audit dépendances et secrets

```bash
node scripts/secret-scan.mjs
cd backend && cargo audit
cd frontend && pnpm audit --prod
```

Le scan de secrets échoue si un `.env`, une clé privée ou un fichier interdit est suivi par git. Il n’affiche jamais la valeur d’un secret.

`pnpm audit --prod` est non bloquant en CI si le réseau d’audit échoue.

## CI GitHub Actions

Le workflow `.github/workflows/ci.yml` définit :

1. **rust** — `cargo fmt --check`, `cargo clippy -- -D warnings`, `cargo build --release`, `cargo test --workspace`, FFmpeg installé
2. **frontend** — `pnpm exec next typegen`, puis `pnpm exec tsc --noEmit`, lint non bloquant, `pnpm build` avec `NEXT_PUBLIC_*` factices
3. **sql-static** — `node scripts/validate-sql.mjs`
4. **e2e-smoke** — Playwright Chromium sur `/` et `/login`
5. **audit** — scan de secrets, `cargo audit`, `pnpm audit --prod` (non bloquant)

Il n’y a **pas** de job de déploiement. La CI n’utilise aucun secret (`SUPABASE_SECRET_KEY`, clés fournisseurs, comptes utilisateurs).

## Ce qui n’est pas couvert

Ces vérifications **ne** valident **pas** :

- les politiques RLS live avec deux vrais utilisateurs (nécessite une base jetable type Supabase local)
- l’application des migrations sur un Postgres réel, et jamais sur la production
- l’authentification Supabase réelle, Storage, ou les fournisseurs IA
- le worker en boucle contre une table `jobs` réelle
- le pipeline de génération complet hors du test de timeline courte
- les parcours Playwright connectés (studio, éditeur, lecture)
- CORS de production ou un hôte déployé

Un `cargo test`, un `pnpm build` et un smoke Playwright verts ne remplacent pas un essai local de l’API, du worker et du frontend avec vos propres clés de développement.
