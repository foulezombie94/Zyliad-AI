# Continuité

Ce que le dépôt permet de reprendre, et ce qui casse si la seule personne liée à l’historique Git n’est plus disponible. Inventaire du 24 décembre 2026. Légende : [DUE_DILIGENCE.md](./DUE_DILIGENCE.md).

## Bus factor

| Élément | Marque | Constat |
| --- | --- | --- |
| Nombre d’auteurs Git | **présent** | 1 (`foulezombie94`, 2 commits) |
| `CONTRIBUTORS` / `AUTHORS` | **absent** | |
| Runbook d’astreinte nominatif | **absent** | [RUNBOOKS.md](./RUNBOOKS.md) décrit des pannes locales, pas une personne d’astreinte |
| Second mainteneur GitHub visible | **absent** des remotes | Collaborateurs réels : **invérifiable** |
| Bus factor | **présent** | 1 |

La documentation d’installation ([INSTALL.md](./INSTALL.md), [ONBOARDING.md](./ONBOARDING.md), [README](../README.md)) permet à un développeur de relancer le studio **si** il obtient un projet Supabase et les outils locaux. Elle ne transfère pas les comptes.

## Ce qui tourne sans la personne d’origine

Sous réserve d’une machine Windows avec Node, pnpm, Rust, FFmpeg, et d’un projet Supabase joignable :

1. Cloner `zyliad-ai` (`Zyliad-AI`), pas seulement `origin`.
2. Copier `.env.example` vers `backend/.env` et `frontend/.env.local`.
3. Appliquer le SQL de `backend/supabase/` si le projet est neuf ([MIGRATIONS.md](./MIGRATIONS.md)).
4. Lancer API, frontend, et worker si une clé service est fournie.

Sans clés IA, le pipeline local documenté peut encore produire un MP4. Cela a été décrit dans le README ; une recette de bout en bout n’a pas été rejouée pour cet inventaire de transfert.

| Dépendance | Marque dans le dépôt | Pour relancer |
| --- | --- | --- |
| Code `HEAD` | **présent** sur `zyliad-ai` | Clone de ce remote |
| Code frontend sur `origin` | **absent** comme arbre | Ne pas partir de `ZyliadCode-OFF` seul |
| Projet Supabase | référencé | Accès : **invérifiable** sans titulaire |
| Fichiers `.env` locaux | **présent** sur la machine d’inventaire | Hors Git |
| Hôte déjà en ligne | **absent** | Rien à « garder allumé » côté dépôt |
| Sauvegardes | **absent** | [RESTORE.md](./RESTORE.md) |

## Points de rupture

### 1. Un seul auteur, deux remotes désynchronisés

`origin/main` s’arrête au premier commit. `zyliad-ai/main` contient le produit, la doc, la CI et le `LICENSE`. Si le compte GitHub `foulezombie94` est perdu, les deux dépôts publics restent clonables **tant qu’ils restent publics**. Les droits d’administration, issues, et Actions ne le sont pas.

Changer la visibilité ou supprimer un dépôt : **invérifiable** depuis un clone.

### 2. Frontend de `origin` irrécupérable depuis ce remote

`origin/main` enregistre `frontend` comme gitlink vers `0eaf7b4092d22f887ddf3332efde6c039c18f62d`, sans `.gitmodules`, et sans l’objet commit en local. `frontend/.git.bak/` existe sur la machine d’inventaire. Un tiers qui ne reçoit que `origin` n’a pas le frontend de `HEAD`.

### 3. Supabase hors Git

Auth, crédits, projets, séries, éditeur : le live est sur Supabase. Les SQL du dépôt recréent un schéma ; ils ne restaurent pas les utilisateurs ni les fichiers. Perte du projet ou du compte : perte des données live, sauf sauvegarde externe **invérifiable**.

Les replis codés dans `config.rs` font dépendre un binaire sans `.env` d’un projet précis. Si ce projet est fermé, ces replis cessent de fonctionner.

`SUPABASE_SECRET_KEY` n’est pas dans Git. Sans elle, le worker attend et l’API peut traiter en local. Un environnement qui en a besoin doit la recevoir hors dépôt.

### 4. Pas d’hébergement

Aucun serveur n’est documenté. La continuité « le site public reste en ligne » est **sans objet** d’après le dépôt : il n’y a pas de site public déclaré. La continuité réelle aujourd’hui est un lancement local.

### 5. Kit Higgsfield encore dans Git

Suppressions locales indexées, non commitées. `HEAD` et `origin/main` contiennent encore `_higgsfield-ui-kit/`. Un clone actuel récupère les captures et le prompt. Nettoyage d’historique (si décidé) : non fait. Droit de conserver ces fichiers : **invérifiable**.

### 6. Actifs visuels sans provenance

Logos et JPEG : voir [ASSETS.md](./ASSETS.md). Un repreneur peut faire tourner l’UI avec ces fichiers. Il ne peut pas, à partir du dépôt, démontrer qu’il a le droit de les publier.

### 7. Windows pour le mode local

TTS `System.Speech`, `georgia.ttf`, `Arial` : le README les lie à Windows. Continuité sur macOS / Linux : **invérifiable** sans essai ; le dépôt ne fournit pas d’équivalent versionné.

### 8. Copie de travail non publiée

Au moment de l’inventaire, d’autres fichiers que le kit Higgsfield sont modifiés hors index. Un transfert basé sur `HEAD` ignore ce travail local. Un transfert basé sur le disque inclut des changements non revus.

## Secrets et rotation

| Action | Possible depuis le dépôt seul ? |
| --- | --- |
| Lire la clé service Supabase | **absent** (pas dans Git ; vide en local) |
| Lire la clé publishable de repli | **présent** dans `config.rs` (valeur non reproduite ici) |
| Révoquer les clés | **invérifiable** sans console Supabase |
| Savoir si des clés IA existent ailleurs | **invérifiable** |

Après tout transfert de machine ou de compte, traiter la clé publishable déjà poussée dans l’historique Git comme exposée. La rotation se fait côté Supabase, pas dans ce Markdown.

## Checklist de reprise (constat, pas un plan juridique)

À cocher par qui reprend, hors de ce dépôt :

1. Confirmer le remote source (`zyliad-ai` vs `origin`) et l’état de `frontend` sur `origin`.
2. Obtenir l’accès GitHub en écriture, ou un nouveau remote convenu. Compte cible : non défini ici.
3. Obtenir l’accès Supabase (membres, clés, Auth, Storage).
4. Récupérer ou recréer `.env` sans les committer.
5. Décider du sort du kit Higgsfield encore dans `HEAD` et dans l’historique.
6. Décider du sort des logos et JPEG à provenance **invérifiable**.
7. Ne pas chercher un hôte de production dans ce Git : il n’y en a pas.
8. Prévoir un second détenteur des comptes : aujourd’hui le bus factor constaté est 1.

## Documents d’exploitation déjà dans `HEAD`

Utiles après reprise technique, sans résoudre la titularité :

- [INSTALL.md](./INSTALL.md) — prérequis et lancement
- [OPERATIONS.md](./OPERATIONS.md) — processus locaux
- [RUNBOOKS.md](./RUNBOOKS.md) — pannes courantes
- [DEPLOY.md](./DEPLOY.md) — aucun hôte choisi
- [RESTORE.md](./RESTORE.md) — pas de sauvegarde automatisée
- [ROLLBACK.md](./ROLLBACK.md) — retour arrière Git seulement
- [ACCOUNTS.md](./ACCOUNTS.md) — comptes référencés
- [ASSETS.md](./ASSETS.md) — fichiers et provenance
