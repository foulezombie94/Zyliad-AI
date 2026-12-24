# Retour arrière du code

Ce document décrit comment ramener le **code applicatif** à un commit ou un tag Git connu. Ce sont des **procédures à suivre**. Elles ne prouvent pas qu’un déploiement, un tag de release, ou une sauvegarde existent aujourd’hui.

Le dépôt **n’a pas** d’hôte de production documenté, pas de manifeste de déploiement, et pas de pipeline qui publie une version. Voir [DEPLOY.md](./DEPLOY.md). Tant qu’aucun hébergement n’est choisi, le « déploiement » réel reste le lancement local des trois processus (frontend, API, worker).

Aucun objectif chiffré de reprise (RPO, RTO) n’est défini dans ce dépôt : il n’y a ni calendrier de sauvegarde, ni mesure de durée de restauration.

Données et fichiers : [RESTORE.md](./RESTORE.md). Exploitation locale : [OPERATIONS.md](./OPERATIONS.md).

## Ce que le retour arrière Git fait

Un `git checkout` (ou un `git switch`) vers un commit ou un tag remet les fichiers **suivis par Git** dans l’état de cette révision : sources frontend, sources Rust, SQL versionné dans `backend/supabase/`, documentation, CI.

Ensuite il faut **reconstruire et relancer** les processus. Un checkout seul ne redémarre ni Next.js, ni `zyliad-api`, ni `zyliad-worker`.

Les variables `NEXT_PUBLIC_*` sont lues au **build** du frontend. Après un retour arrière, reconstruire le frontend si l’artefact déployé (ou le `pnpm build` local) a été produit depuis un autre commit.

## Ce que le retour arrière Git ne restaure pas

Un checkout Git **laisse inchangés** :

| Élément | Pourquoi Git ne le touche pas |
| --- | --- |
| `STORAGE_DIR` | Répertoire de fichiers hors Git (défaut `./storage`, souvent `backend/storage` si l’API est lancée depuis `backend/`). Médias de génération, et repli `editor-state/` si le schéma éditeur est absent. |
| Données Supabase Postgres | Tables métier, crédits, jobs, documents éditeur, etc. vivent dans le projet Supabase. |
| Auth Supabase | Comptes, sessions, mots de passe. |
| Buckets Storage `editor`, `zyliad-media`, `zyliad-exports` | Objets Storage. Le code actuel écrit l’éditeur dans `editor` (ou sur disque). Les buckets `zyliad-media` et `zyliad-exports` sont déclarés dans le SQL ; le pipeline de génération écrit aujourd’hui en local (`storage_provider` = `local`). |
| Fichiers `.env` / secrets | Non versionnés. Un ancien code peut encore lire les clés actuelles. |
| Schéma déjà appliqué à la main | Les fichiers SQL du dépôt ne s’exécutent pas au démarrage. Voir [MIGRATIONS.md](./MIGRATIONS.md). |
| Répertoires temporaires `zyliad-editor-*` | Travail FFmpeg sous le répertoire temporaire système. |

Si le code d’une ancienne révision attend un schéma, un bucket, ou des fichiers qui ont changé depuis, le checkout **ne recrée pas** ces données. Traiter alors la restauration des données selon [RESTORE.md](./RESTORE.md), et le schéma selon [MIGRATIONS.md](./MIGRATIONS.md).

## État actuel du dépôt (constaté, pas une cible)

- Branche suivie : historique Git local. Au moment de la rédaction de cette page, `git tag --list` ne renvoie **aucun tag**.
- Un tag n’existe que s’il a été créé plus tard. Avant de s’appuyer sur un tag, le lister : `git tag --list`.
- La CI compile et teste. Elle ne déploie rien et ne crée pas de tag.

Ne pas inventer un nom de tag, une URL d’hôte, ou un numéro de version « de production ».

## Avant tout retour arrière

Ordre d’incident à respecter aussi pour un simple rollback de code, dès que des écritures sont possibles :

1. **Arrêter les écritures** (voir ci-dessous).
2. **Prendre un instantané** de l’état actuel : commit Git en cours, copie de `STORAGE_DIR`, et — seulement si une copie réelle existe ou peut être faite maintenant — Postgres et buckets. Détail dans [RESTORE.md](./RESTORE.md). Un instantané n’existe que s’il a été copié quelque part.
3. **Revenir au code** choisi, reconstruire, relancer.
4. **Vérifier** `GET /health` puis une **connexion de test**.

Ne pas écraser `STORAGE_DIR` ni restaurer Supabase « au cas où » pendant un rollback de code. Ces magasins sont indépendants du checkout.

## Arrêter les écritures

Le but est qu’aucun processus n’écrive plus dans `STORAGE_DIR`, dans Postgres, ni dans Storage pendant le changement de code (et pendant un instantané, s’il est pris).

1. Empêcher de nouveaux usages côté UI si un frontend tourne (arrêter `pnpm dev` / le processus Next.js).
2. Arrêter `zyliad-worker` s’il tourne. Avec `SUPABASE_SECRET_KEY`, c’est lui qui claim les jobs et écrit des fichiers / statuts.
3. Arrêter `zyliad-api`. L’API crée `STORAGE_DIR` au démarrage, sert les fichiers, et sans clé service exécute elle-même générations et exports.
4. Vérifier qu’aucun `ffmpeg` lancé par ces processus n’écrit encore (exports, assemblage).
5. Noter le commit actuel avant de bouger :

```powershell
git rev-parse HEAD
git status
git log -5 --oneline
```

Les commandes Git se lancent depuis la racine du dépôt.

## Choisir la révision cible

Préférer un commit déjà connu comme bon (celui d’avant le changement suspect), identifié par son hash.

```powershell
git log --oneline
git tag --list
```

- Si un **tag** existe et correspond à la version voulue, l’utiliser.
- Sinon, utiliser le **hash de commit**.
- Ne pas utiliser `git reset --hard` ni `git push --force` sur une branche partagée pour « revenir en arrière ». Ces commandes réécrivent l’historique.

Pour inspecter sans modifier la branche courante :

```powershell
git checkout <hash-ou-tag>
```

Git place alors le dépôt en HEAD détaché. Pour rester sur une branche de travail locale dédiée :

```powershell
git switch -c rollback-<hash-court> <hash-ou-tag>
```

Pour annuler des commits déjà publiés **sans** réécrire l’historique distant, `git revert` crée de nouveaux commits. Ce n’est utile que si la branche est partagée et que l’équipe accepte ces commits d’annulation. Ce dépôt n’a pas de procédure de release automatisée autour de ce geste.

## Reconstruire et relancer

Après le checkout, depuis les répertoires habituels ([INSTALL.md](./INSTALL.md), [OPERATIONS.md](./OPERATIONS.md)) :

```powershell
cd backend
cargo build --release --workspace
```

En local, `cargo run -p zyliad-api` et `cargo run -p zyliad-worker` restent valides. Relancer l’API depuis `backend/` pour charger `backend/.env`.

Frontend :

```powershell
cd frontend
pnpm install --frozen-lockfile
pnpm build
```

En développement, `pnpm dev` suffit. Si un build hébergé existe un jour, `NEXT_PUBLIC_API_URL` doit toujours pointer vers l’API réellement joignable ([DEPLOY.md](./DEPLOY.md)).

Relancer dans cet ordre : API, puis worker si `SUPABASE_SECRET_KEY` est renseignée, puis frontend.

Conserver les mêmes `STORAGE_DIR`, `SUPABASE_URL` et clés qu’avant le rollback, sauf si l’incident vient précisément d’une mauvaise config.

## Vérifications après rollback

1. API : `GET /health` doit renvoyer le texte `ok`.

```powershell
curl -sS http://127.0.0.1:8080/health
```

Adapter l’hôte et le port à `API_BIND` de **cette** instance. `/health` ne vérifie ni Supabase, ni le disque, ni le worker.

2. Journaux stdout : `Zyliad API listening on …`. Si le worker est requis : `Zyliad worker started`, sans la boucle `SUPABASE_SECRET_KEY absent`.
3. **Connexion de test** : ouvrir `/login` avec un compte de test (pas un secret collé dans un ticket), atteindre `/studio`, appeler une route authentifiée telle que le chargement de `/v1/me` via l’UI.
4. Contrôler qu’un média déjà présent dans `STORAGE_DIR` se lit encore (les `storage_key` en base doivent toujours pointer vers des fichiers existants). Un rollback de code ne répare pas un fichier manquant.
5. Si le worker est utilisé : une génération ou un export déjà en file doit pouvoir progresser, ou au moins ne pas rester bloqué sans journal.

Si `/health` est `ok` mais que le login échoue, le problème est Auth / CORS / variables `NEXT_PUBLIC_*`, pas le healthcheck. Voir [RUNBOOKS.md](./RUNBOOKS.md).

## Revenir au commit d’avant le rollback

Si le retour arrière était une erreur, revenir au hash noté à l’étape « Arrêter les écritures » :

```powershell
git switch main
git checkout <hash-noté-avant>
```

Adapter le nom de branche à celle réellement utilisée. Reconstruire et relancer comme ci-dessus. Les données écrites **pendant** le rollback restent celles de `STORAGE_DIR` et de Supabase à cet instant.

## Liens

- [RESTORE.md](./RESTORE.md) — sauvegarde et restauration de `STORAGE_DIR`, Postgres, buckets
- [DEPLOY.md](./DEPLOY.md) — absence d’hôte et de manifeste
- [OPERATIONS.md](./OPERATIONS.md) — processus, `STORAGE_DIR`, `/health`
- [RUNBOOKS.md](./RUNBOOKS.md) — API inaccessible, auth, worker
- [MIGRATIONS.md](./MIGRATIONS.md) — SQL manuel, pas de runner
