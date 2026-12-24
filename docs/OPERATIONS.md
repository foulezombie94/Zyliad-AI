# Exploitation locale

Ce document décrit les processus, le healthcheck, les journaux, le stockage et le comportement sans clé service. Il reflète le code actuel, pas une cible de production.

## Processus

Trois processus distincts :

| Processus | Commande | Rôle |
| --- | --- | --- |
| Frontend Next.js | `cd frontend && pnpm dev` | UI sur `http://localhost:3000` |
| API Rust | `cd backend && cargo run -p zyliad-api` | HTTP Axum, défaut `0.0.0.0:8080` |
| Worker Rust | `cd backend && cargo run -p zyliad-worker` | File `jobs`, reconciler, exports éditeur |

L’API et le worker lisent la configuration via `Config::from_env()` : fichiers `.env`, `backend/.env`, puis l’environnement du processus.

Variables utiles en local :

- `API_BIND` (défaut `0.0.0.0:8080`)
- `STORAGE_DIR` (défaut `./storage`)
- `FFMPEG_PATH` (défaut `ffmpeg`)
- `CORS_ORIGIN` (défaut `http://localhost:3000`)
- `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` (avec repli sur les variables `NEXT_PUBLIC_*`)
- `SUPABASE_SECRET_KEY` (optionnelle en local)

Le frontend appelle l’API via `NEXT_PUBLIC_API_URL` (repli `http://localhost:8080`).

## Healthcheck

L’API expose :

```http
GET /health
```

Réponse : corps texte `ok`, sans authentification. Exemple :

```bash
curl -sS http://localhost:8080/health
```

Ce point ne vérifie ni Supabase, ni FFmpeg, ni le disque, ni le worker. Un `ok` signifie seulement que le processus HTTP répond.

Le worker n’expose **aucun** port HTTP. Sa présence se lit dans ses journaux (`Zyliad worker started`).

## Journaux

L’API et le worker écrivent sur **stdout** via `tracing_subscriber`. Le filtre par défaut inclut le niveau `info`. `RUST_LOG` (filtre `EnvFilter::from_default_env`) permet d’ajuster le niveau.

Messages utiles :

- API : `Zyliad API listening on …`
- Worker démarré : `Zyliad worker started`
- Worker sans clé service : `SUPABASE_SECRET_KEY absent: le worker attend la clé service. L'API traite déjà les générations en local.`
- Échec de tick worker : `worker tick failed`
- Échec reconciler : `reconciler failed`
- Échec export éditeur côté worker : `editor export tick failed`
- Poller éditeur API : `editor poller: …`

Il n’y a pas d’agrégateur de logs ni de fichier journal applicatif. Rediriger stdout/stderr vers le collecteur de l’hôte si besoin.

## `STORAGE_DIR`

Au démarrage, l’API crée `STORAGE_DIR` s’il n’existe pas. Les fichiers locaux y sont rangés, notamment :

- médias de génération servis depuis le stockage local (`storage_key` relatif à `STORAGE_DIR`)
- état éditeur de repli disque : `STORAGE_DIR/editor-state/`
  - `jobs/{id}.json` : jobs d’export si les tables éditeur sont absentes
  - `uploads/` et `files/` : métadonnées et fichiers uploadés
  - `docs/` : documents d’éditeur
  - `exports/{id}.mp4` : export local si l’upload Storage échoue sans clé service

Les répertoires de travail FFmpeg d’export éditeur sont sous le répertoire temporaire système (`zyliad-editor-{job_id}`), pas sous `STORAGE_DIR`.

`STORAGE_DIR` doit être accessible en écriture. Un disque plein fait échouer écritures, exports et parfois le démarrage.

La limite de corps HTTP de l’API est de 80 Mio.

## Jobs de génération

Quand un utilisateur lance une production, l’API insère une ligne dans la table `jobs` (`generation.run`, `generation.reassemble`, ou `shot.regenerate`) puis :

- **avec** `SUPABASE_SECRET_KEY` : l’API n’exécute pas le travail ; le worker prend le job `queued`, le passe en `running`, puis `succeeded` ou `failed` / requeue
- **sans** `SUPABASE_SECRET_KEY` : l’API lance le pipeline en tâche de fond dans son propre processus (`spawn_or_defer`)

Le worker, s’il a la clé service, boucle toutes les 2 secondes : un job `queued`, puis le reconciler, puis un tick d’export éditeur.

Le reconciler (worker uniquement) :

- interroge les `provider_jobs` encore `submitted` / `processing` / `unknown`
- reprend les `jobs` `running` dont `locked_at` a plus de 15 minutes (requeue si `attempts < 2`, sinon `failed` avec `job bloqué`)
- marque en échec les générations encore en cours créées il y a plus de 20 minutes

## Jobs d’export éditeur

Les exports passent par `editor_export_jobs` (ou le repli disque si le schéma éditeur est absent).

- **Avec clé service** : le poller de l’API et le worker appellent `claim_editor_export_job`. Cette fonction SQL remet en `queued` les jobs `running` / `cancel_requested` dont le verrou a plus de 12 minutes, puis claim le plus ancien `queued`.
- **Sans clé service** : l’API claim le job de l’utilisateur (`claim_own_editor_export_job`) et l’exécute elle-même. Un seul export local par utilisateur tourne à la fois dans le processus API.
- **Schéma éditeur absent** : les jobs sont des fichiers JSON sous `STORAGE_DIR/editor-state/jobs/`.

Sans clé service, un job `running` ou `cancel_requested` dont le verrou a plus de 12 minutes est repris à la consultation du statut ou au démarrage d’un nouvel export : `cancelled`, `failed` (`Export interrompu (délai dépassé).`) ou `queued` selon `attempts` / `max_attempts`.

Un utilisateur ne peut avoir qu’un export actif (`queued`, `running`, `cancel_requested`). Un second démarrage renvoie le job déjà en cours (`duplicate: true`).

## Sans `SUPABASE_SECRET_KEY`

Comportement actuel si la variable est vide ou absente :

- le worker **ne traite aucun job** ; il journalise l’avertissement et attend 15 secondes
- l’API exécute elle-même générations, réassemblages et régénérations de plans
- l’API exécute elle-même les exports éditeur de l’utilisateur connecté
- le poller éditeur de l’API ne claim rien via la clé service (`process_available_jobs` retourne immédiatement)
- les webhooks fournisseurs répondent `{ ok: true }` **sans** écrire `webhook_events` ni mettre à jour `provider_jobs`
- le reconciler ne tourne pas (il vit dans le worker, qui n’a pas de jeton service)

Ce mode convient au développement local. Il ne remplace pas un worker dès que plusieurs instances d’API ou une file durable sont nécessaires : les tâches de fond vivent alors dans le processus API.

## CORS

L’API n’autorise **qu’une** origine : `CORS_ORIGIN`. Si la valeur n’est pas un en-tête HTTP valide, le repli est `http://localhost:3000`. Méthodes : GET, HEAD, POST, PATCH, DELETE, OPTIONS.

## Reprise

- [ROLLBACK.md](./ROLLBACK.md)
- [RESTORE.md](./RESTORE.md)
