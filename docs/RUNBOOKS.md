# Runbooks

Procédures pratiques alignées sur le code actuel. Les journaux sont sur stdout. Ne pas coller de secrets dans les tickets ou les journaux partagés.

## API inaccessible

**Symptômes :** le frontend ne joint plus l’API, `GET /health` échoue, le processus API n’écoute plus.

1. Vérifier que le processus `zyliad-api` tourne et que le port correspond à `API_BIND` (défaut `8080`).
2. Appeler `curl -sS http://127.0.0.1:8080/health`. Attendu : `ok`.
3. Lire stdout : `Zyliad API listening on …` au démarrage. Une erreur de bind (port déjà pris) empêche l’écoute.
4. Vérifier `STORAGE_DIR` : l’API crée ce répertoire au démarrage ; un échec de création arrête le processus.
5. Côté navigateur, une erreur CORS n’est pas une API morte : `/health` peut répondre alors que l’origine frontend n’est pas `CORS_ORIGIN`.
6. Relancer `cargo run -p zyliad-api` depuis `backend/` après correction.

`/health` ne dit rien de Supabase ni du worker.

## Worker arrêté

**Symptômes :** générations ou exports restent `queued` alors que `SUPABASE_SECRET_KEY` est renseignée.

Avec la clé service, l’API **n’exécute pas** les générations (`spawn_or_defer` rend la main au worker). Les jobs restent dans la table `jobs` avec `status = queued`.

1. Vérifier que `zyliad-worker` tourne. Chercher `Zyliad worker started`.
2. Si le journal répète `SUPABASE_SECRET_KEY absent`, le worker attend : soit renseigner la clé et redémarrer le worker, soit accepter le mode local (API seule, sans clé).
3. Si la clé est présente, le worker doit ticker toutes les 2 secondes. Des lignes `worker tick failed` ou `reconciler failed` indiquent une erreur Supabase ou pipeline.
4. Contrôler la table `jobs` : un job `queued` trop longtemps, ou `running` avec `locked_at` ancien.
5. Relancer le worker. Le reconciler reprend les jobs `running` verrouillés depuis plus de 15 minutes.

Sans clé service, un worker arrêté est normal : l’API traite déjà les générations en local.

## Export éditeur bloqué

**Symptômes :** statut `queued`, `running` ou `cancel_requested` qui ne progresse plus. Consulter `GET /v1/editor/exports/{id}` (authentifié).

### Avec `SUPABASE_SECRET_KEY`

1. L’API et le worker claim via `claim_editor_export_job` (rôle service). Si les deux sont arrêtés, le job reste `queued`.
2. Un job `running` / `cancel_requested` dont `locked_at` a plus de **12 minutes** est remis en `queued` au prochain claim.
3. Relancer API et/ou worker. Vérifier `editor export tick failed` et `editor poller`.
4. Lire `error` sur la ligne `editor_export_jobs`. Statuts terminaux : `completed`, `failed`, `cancelled`.
5. Un export `failed` peut être relancé via `POST /v1/editor/exports/{id}/retry` tant que `attempts < max_attempts` (défaut 2). Au-delà : `Nombre maximal de tentatives atteint.`
6. Annulation : `POST /v1/editor/exports/{id}/cancel` passe `queued` → `cancelled`, sinon `cancel_requested`. Le rendu observe ce statut environ toutes les 400 ms.

### Sans `SUPABASE_SECRET_KEY`

1. L’API exécute le job de l’utilisateur. Un seul export local par utilisateur à la fois dans ce processus.
2. Consulter le statut : si le job est encore `queued`, l’API tente de le relancer.
3. Verrou de plus de 12 minutes, job absent de la mémoire locale : reprise automatique (`queued`, `failed` avec `Export interrompu (délai dépassé).`, ou `cancelled`).
4. Redémarrer l’API si le processus a été tué pendant un `running`.

### Repli disque (tables éditeur absentes)

Si Supabase répond que `editor_export_jobs` / `editor_uploads` / `editor_docs` n’existent pas, l’état est dans `STORAGE_DIR/editor-state/jobs/{id}.json`. Un second export du même utilisateur alors qu’un job est actif renvoie le job existant (`duplicate: true`).

## Erreur FFmpeg

**Symptômes :** génération ou export en `failed`, message contenant `ffmpeg`, `ffmpeg export failed`, ou fichier de sortie trop petit / absent.

1. Vérifier que le binaire de `FFMPEG_PATH` (défaut `ffmpeg`) est exécutable : `ffmpeg -version`.
2. Vérifier l’espace disque de `STORAGE_DIR` et du répertoire temporaire (`zyliad-editor-{id}` pour les exports).
3. Lire `jobs.last_error` ou `editor_export_jobs.error` et les journaux API/worker.
4. Un export éditeur en échec peut être retenté (`retry`) dans la limite de `max_attempts`. Une génération en échec se relance depuis le studio (nouvelle production).
5. En CI ou sans FFmpeg, le test `renders_short_timeline_720p_and_1080p` doit être ignoré ; en runtime, FFmpeg reste obligatoire pour produire une vidéo.

Les exports éditeur choisissent un encodeur disponible (`libx264` en dernier recours). Un FFmpeg trop minimal peut faire échouer le rendu.

## Disque plein

**Symptômes :** erreurs d’écriture, exports incomplets, API qui ne démarre pas, healthcheck éventuellement encore `ok` si le processus tourne déjà.

1. Contrôler l’espace libre du volume qui porte `STORAGE_DIR` et le répertoire temporaire système.
2. Inspecter `STORAGE_DIR` : médias de génération, `editor-state/jobs`, `editor-state/exports`, uploads.
3. Les répertoires temporaires `zyliad-editor-*` sont nettoyés en fin de job réussi ou en échec de rendu ; un crash peut les laisser.
4. Libérer de l’espace, puis relancer les jobs `failed` ou attendre la reprise des verrous périmés.
5. Ne pas supprimer `STORAGE_DIR` d’une instance encore en train de servir des fichiers.

## Erreur d’authentification

**Symptômes :** HTTP 401, messages `Token manquant.`, `Session invalide.`, `Utilisateur introuvable.`

1. Les routes `/v1/*` exigent `Authorization: Bearer <access_token>` (sauf `/health` et les webhooks).
2. L’API valide le jeton auprès de `{SUPABASE_URL}/auth/v1/user` avec la clé publiable. Un jeton expiré ou d’un autre projet donne `Session invalide.`
3. Vérifier que le frontend a une session Supabase et que `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` correspondent au backend (`SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY`).
4. Se reconnecter dans l’UI, puis rejouer l’appel.
5. Un 403 (`Export inaccessible.`, `Asset inaccessible.`, `Génération inaccessible.`) est un problème de droits, pas d’absence de jeton.

Ne jamais journaliser le jeton Bearer ni `SUPABASE_SECRET_KEY`.

## Workspace introuvable

**Symptômes :** HTTP 404, corps `Workspace introuvable`. Les routes métier (`/v1/me`, projets, éditeur, etc.) appellent `workspace_for`.

1. L’API cherche d’abord un `workspaces` dont `owner_id` est l’utilisateur.
2. Sinon elle lit `workspace_members` pour cet utilisateur, puis le workspace correspondant.
3. S’il n’y a ni workspace possédé ni adhésion, la réponse est 404.
4. Vérifier dans Supabase que le profil / trigger de création de workspace a bien créé une ligne pour cet utilisateur, et que le jeton correspond au bon projet.
5. Un 401 préalable (`Session invalide.`) empêche d’atteindre cette étape : corriger l’auth d’abord.

Ce runbook ne crée pas le workspace à la main dans le code applicatif. Sur un projet neuf, appliquer d’abord `backend/supabase/core_schema.sql` (trigger `handle_new_user`), puis `backend/supabase/editor_schema.sql`. Voir [MIGRATIONS.md](./MIGRATIONS.md).

## Reprise

- [ROLLBACK.md](./ROLLBACK.md)
- [RESTORE.md](./RESTORE.md)
