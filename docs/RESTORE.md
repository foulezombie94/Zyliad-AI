# Sauvegarde et restauration des données

Ce document décrit des **procédures à suivre** pour copier puis remettre en place les données dont l’application a besoin. **Ce n’est pas une preuve que des sauvegardes existent aujourd’hui.**

Le dépôt **ne contient aucun** job, script, workflow CI, ni service qui sauvegarde `STORAGE_DIR`, Postgres, ou les buckets Storage. Aucun RPO ni RTO n’est défini : sans calendrier de copie ni restauration déjà mesurée, tout chiffre serait inventé.

Il n’y a pas d’hôte de production documenté ([DEPLOY.md](./DEPLOY.md)). Les chemins ci-dessous sont ceux de la machine qui exécute réellement l’API (souvent un poste local). Remplacer `STORAGE_DIR` par la valeur **effective** du processus, pas par un chemin de serveur imaginaire.

Retour arrière du code uniquement : [ROLLBACK.md](./ROLLBACK.md). Un checkout Git ne remet ni les fichiers, ni Supabase.

## Ce qui manque aujourd’hui

Constaté dans le dépôt, pas une liste d’intentions :

- Aucune sauvegarde automatisée de `STORAGE_DIR`.
- Aucun `pg_dump` planifié, aucun export Postgres dans la CI (`.github/workflows/ci.yml` compile et teste seulement).
- Aucune copie planifiée des buckets `editor`, `zyliad-media`, `zyliad-exports`.
- `DATABASE_URL` apparaît dans `.env.example` mais **n’est pas lu** par `Config::from_env()`. L’API parle à Supabase en HTTP (PostgREST, Auth, Storage), pas via une URL Postgres locale.
- Les fichiers SQL de `backend/supabase/` recréent un schéma. Ils **ne sont pas** un dump des données live.
- La CI n’appelle pas le projet Supabase et ne télécharge aucun objet Storage.

Tant qu’une copie n’a pas été faite **hors** de ce dépôt et **vérifiée** (fichiers présents, dump lisible, objets listés), considérer qu’il n’y a **rien à restaurer**.

Les sauvegardes éventuellement proposées par le tableau de bord d’un projet Supabase hébergé dépendent de l’offre et des réglages de **ce** projet. Ce dépôt ne les active pas, ne les liste pas, et ne permet pas d’affirmer qu’elles sont en place. Les vérifier dans le tableau de bord du projet réellement utilisé, au moment de l’incident.

## Magasins à couvrir

L’état utile est réparti. Une copie d’un seul magasin laisse les autres incohérents (par exemple une ligne `assets.storage_key` sans fichier, ou un objet `editor` sans ligne `editor_uploads`).

| Magasin | Rôle actuel | Dans Git ? |
| --- | --- | --- |
| `STORAGE_DIR` | Fichiers de génération (`storage_key` relatif). Repli éditeur `editor-state/` (jobs, uploads, docs, exports locaux) si le schéma éditeur manque, ou si Storage échoue **sans** clé service. | non |
| Postgres Supabase | Auth, tables métier, crédits, jobs, métadonnées éditeur. Dictionnaire : [DATABASE.md](./DATABASE.md). | non (seulement le SQL de schéma) |
| Bucket `editor` | Médias et exports éditeur lorsque l’upload Storage réussit. Nom dans le code : `EDITOR_BUCKET`. | non |
| Buckets `zyliad-media`, `zyliad-exports` | Déclarés dans `backend/supabase/core_schema.sql` et décrits comme présents sur le projet live. Le pipeline de génération actuel écrit en local. Les copier quand même s’ils contiennent des objets. | non |
| `.env` / secrets | Nécessaires pour relancer, hors Git. | non |

Hors périmètre Zyliad documenté : le projet live peut aussi avoir `chat-attachments` et `chat-avatars` ([DATABASE.md](./DATABASE.md)). Ils ne sont pas dans le SQL du dépôt. Ne pas les oublier seulement si l’incident porte sur le projet Supabase entier.

Les répertoires temporaires `zyliad-editor-{id}` ne sont pas une source de vérité.

R2 est lu par la config et **non branché** : le pipeline n’y écrit pas.

## Ordre d’incident

Suivre cet ordre. Ne pas restaurer par-dessus un système encore en train d’écrire.

1. **Arrêter les écritures**
2. **Prendre un instantané** de l’état actuel (même corrompu) avant d’écraser quoi que ce soit
3. **Restaurer** depuis une copie **dont l’existence a été constatée**
4. **Vérifier** `GET /health` puis une **connexion de test**

Si aucune copie antérieure n’existe, l’étape 3 est impossible. L’instantané de l’étape 2 sert alors à limiter la perte, pas à revenir à un état d’hier.

### 1. Arrêter les écritures

1. Arrêter le frontend (plus de nouveaux appels UI).
2. Arrêter `zyliad-worker`.
3. Arrêter `zyliad-api`.
4. Attendre la fin des `ffmpeg` encore lancés par ces processus.
5. Noter le commit Git (`git rev-parse HEAD`) et la valeur réelle de `STORAGE_DIR`.

`GET /health` peut encore répondre tant que l’API tourne : ce n’est pas un signal d’arrêt des écritures.

### 2. Instantané de l’état actuel

Faire ces copies **après** l’arrêt, vers un répertoire hors de `STORAGE_DIR` et hors du working tree Git si possible. Nommer le dossier avec la date du jour. Ne pas coller de secrets dans le nom.

Sans ces copies, une restauration ratée n’a plus d’état de repli.

### 3. Restaurer

Uniquement depuis une copie identifiée (date, machine, projet Supabase). Restaurer **ensemble** fichiers, base et buckets qui doivent rester cohérents. Voir les sections plus bas.

### 4. Vérifier

1. Relancer l’API, puis le worker si la clé service est définie, puis le frontend.
2. `GET /health` → corps `ok` :

```powershell
curl -sS http://127.0.0.1:8080/health
```

Adapter hôte et port à `API_BIND`. `/health` ne lit ni Postgres, ni Storage, ni `STORAGE_DIR`.

3. **Connexion de test** sur `/login` avec un compte de test, puis `/studio`. Un 401 / `Session invalide.` après restore Auth se traite comme dans [RUNBOOKS.md](./RUNBOOKS.md).
4. Ouvrir un projet dont on connaît l’asset : le fichier doit se lire. Contrôler un document éditeur et, si possible, un objet du bucket `editor`.
5. Vérifier le solde `credit_ledger` d’un workspace de test : un restore Postgres partiel peut laisser un `balance_after` incohérent.

## `STORAGE_DIR`

### Où il se trouve

- Variable `STORAGE_DIR`, défaut `./storage`.
- Chemin **relatif au répertoire de lancement**. API lancée depuis `backend/` → souvent `backend/storage`.
- L’API crée le répertoire au démarrage. Un restore vers un autre chemin exige de mettre à jour `STORAGE_DIR` avant de relancer.

Contenu typique ([OPERATIONS.md](./OPERATIONS.md)) :

- médias de génération
- `editor-state/jobs/`, `uploads/`, `files/`, `docs/`, `exports/`

### Copie (sauvegarde manuelle)

Processus arrêtés. Exemple PowerShell, en remplaçant les chemins par ceux de **cette** machine :

```powershell
$src = "C:\chemin\effectif\vers\STORAGE_DIR"
$dst = "C:\chemin\vers\instantane\STORAGE_DIR"
Copy-Item -Path $src -Destination $dst -Recurse -Force
```

Vérifier ensuite que `$dst` contient les mêmes fichiers utiles (au minimum un listing récursif et la taille totale). Une copie non relue n’est pas une sauvegarde confirmée.

```powershell
Get-ChildItem -Path $dst -Recurse -File | Measure-Object -Property Length -Sum
```

### Restauration

Processus toujours arrêtés.

1. Renommer le `STORAGE_DIR` actuel (ne pas le supprimer avant d’avoir l’instantané de l’étape 2).
2. Recopier la sauvegarde **constatée** vers le chemin attendu par `STORAGE_DIR`.
3. Vérifier les droits d’écriture du compte qui lance l’API.
4. Relancer et contrôler la lecture d’un asset connu.

Ne pas restaurer `STORAGE_DIR` seul si Postgres a avancé depuis la copie : les `storage_key` en base doivent encore correspondre aux fichiers.

## Postgres Supabase

L’application n’embarque pas d’outil de dump. La procédure ci-dessous suppose un accès opérateur au projet (tableau de bord, ou chaîne de connexion Postgres fournie par Supabase). Cette chaîne **n’est pas** dans le code runtime.

### Copie (sauvegarde manuelle)

Choisir **une** méthode réellement disponible, puis **vérifier** le fichier produit :

- Export / backup proposé par le tableau de bord du projet, **si** l’offre et les réglages du projet le permettent. Télécharger le fichier et confirmer sa taille. Cette page n’affirme pas que l’option est active.
- `pg_dump` vers un fichier local, avec la chaîne de connexion du projet, depuis un poste qui a `pg_dump` installé. Inclure les schémas nécessaires à l’app : au minimum `public` ; Auth (`auth`) et Storage (`storage`, métadonnées d’objets) si l’outil et les droits le permettent. Un dump `public` seul **ne remet pas** les comptes Auth ni les octets des fichiers Storage.

Exemple de forme, **sans** hôte ni mot de passe inventés :

```powershell
pg_dump --format=custom --file="zyliad-postgres.dump" "<chaine-de-connexion-fournie-par-supabase>"
```

Relire le dump (`pg_restore --list` sur un dump custom) avant de le considérer utilisable. Stocker le fichier hors Git. Ne pas committer de dump : il contient des données personnelles.

Le SQL `core_schema.sql` puis `editor_schema.sql` sert à recréer un schéma vide ou manquant ([MIGRATIONS.md](./MIGRATIONS.md)). Ce n’est pas une restauration de données.

### Restauration

1. Confirmer que le dump ou le backup tableau de bord **existe** et correspond au bon projet.
2. Préférer restaurer vers un projet ou une base de **rechange** d’abord, si l’on en a un. Ce dépôt n’en provisionne aucun.
3. Restaurer selon l’outil utilisé (`pg_restore`, ou la procédure de restore du tableau de bord). Une restauration live **écrase** l’état actuel : l’instantané de l’étape 2 doit déjà être fait.
4. Vérifier la présence des tables listées dans [DATABASE.md](./DATABASE.md) et d’au moins un utilisateur de test capable de se connecter.
5. Réappliquer le SQL du dépôt seulement si des objets de schéma manquent après restore. `CREATE TABLE IF NOT EXISTS` n’ajoute pas les colonnes d’une table déjà présente.

Un restore Postgres **ne remet pas** les fichiers de `STORAGE_DIR` ni les octets des buckets.

## Buckets Storage `editor`, `zyliad-media`, `zyliad-exports`

Les métadonnées Storage vivent dans Postgres (`storage.objects`, `storage.buckets`). Les **octets** sont dans le service Storage. Copier la base sans copier les objets laisse des références cassées.

Le code applicatif uploade et signe le bucket **`editor`** (`backend/crates/media/src/editor_export/storage.rs`). Les buckets **`zyliad-media`** et **`zyliad-exports`** sont créés par le SQL core. Les inclure dans toute copie du projet, même si le pipeline actuel n’y écrit pas.

### Copie (sauvegarde manuelle)

Processus arrêtés, avec un jeton autorisé à lire les buckets privés (clé service, hors Git, hors tickets) :

1. Lister les objets de chaque bucket (`editor`, `zyliad-media`, `zyliad-exports`).
2. Télécharger chaque objet en conservant le chemin (`{workspace_id}/{id}.{ext}` pour l’éditeur).
3. Conserver à côté un listing (chemins + tailles) pour contrôler la restauration.
4. Vérifier que le nombre d’objets téléchargés correspond au listing.

Outils possibles, selon ce qui est déjà installé sur le poste opérateur : tableau de bord Storage, API Storage du projet (`/storage/v1/object/...`), ou CLI Supabase. Ce dépôt n’installe ni n’enveloppe aucun de ces outils.

Sans clé service, un téléchargement exhaustif des buckets privés peut être impossible. Dans ce cas, noter l’échec : l’absence de copie n’est pas une sauvegarde.

### Restauration

1. Recréer les buckets s’ils manquent (SQL du dépôt, ou tableau de bord), avec les mêmes noms, visibilité privée, et limites déjà documentées (`editor` 80 Mio ; `zyliad-media` / `zyliad-exports` 500 Mio).
2. Réuploader chaque objet **au même chemin**.
3. Contrôler listing et tailles par rapport à la copie.
4. Vérifier les policies : éditeur = membre du workspace (premier dossier) ; `zyliad-media` / `zyliad-exports` = premier dossier égal à `auth.uid()`. Voir [DATABASE.md](./DATABASE.md) et [MIGRATIONS.md](./MIGRATIONS.md).
5. Depuis l’UI, ouvrir un média éditeur déjà connu.

Réuploader les octets sans restaurer Postgres laisse des fichiers orphelins. Restaurer Postgres sans les octets laisse des `storage_path` / exports introuvables.

## Secrets et config

Après restore, les processus ont encore besoin de `backend/.env` et `frontend/.env.local` (ou de l’environnement de l’hôte, le jour où un hôte existe). Ces fichiers ne sont pas dans Git. Une restauration de données sans les clés Supabase du **même** projet ne permet pas le login.

Ne pas afficher `SUPABASE_SECRET_KEY` ni les jetons Bearer.

## Après restauration

Reprendre les vérifications de l’ordre d’incident : `/health`, login de test, lecture d’un média `STORAGE_DIR`, lecture d’un objet `editor` si ce bucket est utilisé, worker si la clé service est définie.

Si le code a aussi changé, traiter le code à part via [ROLLBACK.md](./ROLLBACK.md). Données et Git restent deux opérations distinctes.

## Liens

- [ROLLBACK.md](./ROLLBACK.md) — retour arrière du code seulement
- [OPERATIONS.md](./OPERATIONS.md) — `STORAGE_DIR`, processus, `/health`
- [DEPLOY.md](./DEPLOY.md) — pas d’hôte ni de volume de production documenté
- [DATABASE.md](./DATABASE.md) — tables et buckets
- [MIGRATIONS.md](./MIGRATIONS.md) — SQL de schéma, pas un dump
- [RUNBOOKS.md](./RUNBOOKS.md) — auth, disque, worker
