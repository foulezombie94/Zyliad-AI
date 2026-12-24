# Déploiement

## État actuel

Le dépôt **n’a pas** de manifeste de déploiement : pas de Dockerfile, pas de Compose, pas de configuration Fly, Render, Vercel, Kubernetes, ni d’hôte de production documenté dans le code.

La CI (`.github/workflows/ci.yml`) compile et teste uniquement. Elle ne déploie rien.

Ce document liste ce qu’il faudra fournir le jour où un premier hébergement sera choisi. Il n’invente pas d’URL, de région, ni de fournisseur.

## Processus à héberger

Trois processus, comme en local :

1. **Frontend** Next.js (`frontend/`)
2. **API** `zyliad-api` (HTTP)
3. **Worker** `zyliad-worker` (pas de port HTTP)

FFmpeg doit être installé sur les machines qui exécutent l’API (mode sans clé service, portraits, assemblage) et le worker.

`STORAGE_DIR` doit pointer vers un volume **persistant** et accessible en écriture par l’API (et par le worker s’il écrit des fichiers locaux).

## Variables d’environnement

Ne pas committer de fichiers `.env`. Ne pas afficher les valeurs secrètes.

### Frontend (build et runtime Next.js)

Ces variables `NEXT_PUBLIC_*` sont lues au **build** :

| Variable | Rôle |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL du projet Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clé publiable Supabase |
| `NEXT_PUBLIC_API_URL` | URL publique de l’API, sans slash final de préférence. Repli code : `http://localhost:8080` |

Si `NEXT_PUBLIC_API_URL` reste sur `localhost` dans un build hébergé, le navigateur des utilisateurs appellera leur propre machine, pas l’API.

### Backend (API et worker)

| Variable | Obligatoire | Défaut / notes |
| --- | --- | --- |
| `SUPABASE_URL` | oui en pratique | Repli : `NEXT_PUBLIC_SUPABASE_URL`, puis une URL de projet déjà présente dans le code |
| `SUPABASE_PUBLISHABLE_KEY` | oui en pratique | Repli : `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| `SUPABASE_SECRET_KEY` | oui dès que le worker doit travailler | Absente : le worker attend ; l’API traite en local |
| `API_BIND` | non | `0.0.0.0:8080` |
| `STORAGE_DIR` | non | `./storage` — à fixer explicitement en hébergement |
| `FFMPEG_PATH` | non | `ffmpeg` |
| `CORS_ORIGIN` | oui hors local | Une seule origine, défaut `http://localhost:3000` |
| `OPENAI_API_KEY`, `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, `KLING_API_KEY`, `VEO_API_KEY` | non | Sans clés, génération locale FFmpeg |
| `WEBHOOK_SECRET` | non | Si défini, les webhooks exigent l’en-tête `x-webhook-secret` |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY`, `R2_SECRET_KEY`, `R2_BUCKET` | non | Lus par le code ; le stockage effectif actuel est local / Supabase Storage selon le flux |
| `RUST_LOG` | non | Filtre des journaux stdout |

`DATABASE_URL` apparaît dans `.env.example` mais n’est pas lu par `Config::from_env()` aujourd’hui.

Les noms d’environnement ci-dessus sont ceux de `.env.example` et de `Config::from_env()` : `R2_ACCESS_KEY`, `R2_SECRET_KEY`, `KLING_API_KEY`, `VEO_API_KEY`, `WEBHOOK_SECRET`. Les anciens alias R2 (`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`) ne sont pas lus.

## CORS

L’API autorise une seule origine : exactement `CORS_ORIGIN` (schéma + hôte + port). Ce doit être l’origine publique du frontend, par exemple `https://app.example`.

Une origine incorrecte laisse `/health` fonctionner tout en bloquant le navigateur.

## `NEXT_PUBLIC_API_URL`

- Local : `http://localhost:8080`
- Hébergé : URL HTTPS publique de l’API, joignable depuis le navigateur
- À définir **avant** `pnpm build` du frontend

L’API doit être exposée en HTTPS derrière le reverse-proxy de l’hôte choisi. Le code écoute en HTTP sur `API_BIND`.

## Checklist prudente pour un premier déploiement

À faire seulement après choix explicite d’un hôte. Cette liste ne déclenche aucun déploiement.

1. Confirmer qu’aucun manifeste n’existe encore ; écrire l’infra dans un changement dédié, hors de cette CI.
2. Provisionner un projet Supabase, appliquer `backend/supabase/core_schema.sql` puis `backend/supabase/editor_schema.sql`, vérifier Auth et Storage (`editor`).
3. Préparer les secrets hors git (`SUPABASE_SECRET_KEY`, clés fournisseurs). Ne pas les mettre dans la CI actuelle.
4. Choisir `STORAGE_DIR` sur un volume persistant ; prévoir la surveillance d’espace disque.
5. Installer FFmpeg sur API et worker ; vérifier `ffmpeg -version`.
6. Définir `CORS_ORIGIN` sur l’origine frontend réelle.
7. Builder le frontend avec `NEXT_PUBLIC_API_URL` égal à l’URL publique de l’API.
8. Démarrer l’API, vérifier `GET /health` → `ok`.
9. Démarrer le worker **avec** `SUPABASE_SECRET_KEY` ; vérifier `Zyliad worker started` et l’absence de la boucle d’attente de clé.
10. Vérifier les journaux stdout des deux processus Rust.
11. Tester un compte réel : login, `/v1/me`, création de projet. En cas de `Workspace introuvable`, corriger les données Supabase avant d’ouvrir l’accès.
12. Lancer une génération courte et un export éditeur ; suivre `jobs` et `editor_export_jobs`.
13. Vérifier qu’un second export simultané du même utilisateur est refusé ou renvoyé comme doublon.
14. Ne pas considérer la CI verte comme une preuve de déploiement : elle n’appelle ni Supabase ni l’API démarrée.

Tant que ces points ne sont pas faits sur un hôte réel, le projet reste un lancement local (`pnpm dev`, `cargo run -p zyliad-api`, `cargo run -p zyliad-worker`).

## Reprise

- [ROLLBACK.md](./ROLLBACK.md)
- [RESTORE.md](./RESTORE.md)
