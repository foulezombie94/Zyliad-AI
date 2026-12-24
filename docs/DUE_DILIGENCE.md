# Due diligence — transfert

Inventaire factuel du dépôt local `Zilyad Ai` au 24 décembre 2026. Ce document ne crée aucun droit, ne désigne aucun titulaire juridique, et ne remplace pas un acte de cession.

Légende utilisée ici et dans [ASSETS.md](./ASSETS.md), [ACCOUNTS.md](./ACCOUNTS.md) et [CONTINUITY.md](./CONTINUITY.md) :

| Marque | Sens |
| --- | --- |
| **présent** | Constaté dans le dépôt, l’historique Git, ou la copie de travail |
| **absent** | Cherché et non trouvé |
| **invérifiable** | Le dépôt ne permet pas de conclure (titularité, licence, accès console, contrat) |

Aucun secret n’est recopié. Les fichiers `backend/.env` et `frontend/.env.local` existent en local ; seules la présence des noms de variables est notée.

## Instantané Git

| Élément | Marque | Constat |
| --- | --- | --- |
| Branche locale | **présent** | `main`, alignée sur `zyliad-ai/main` |
| `HEAD` | **présent** | `9e32e27` — « Publier Zyliad AI : produit studio, docs et CI » (2026-12-24) |
| Premier commit | **présent** | `4e7558f` — « Premier commit : projet complet » (2026-12-23) |
| Auteurs Git | **présent** | Un seul auteur dans `git shortlog` : `foulezombie94` (2 commits) |
| Bus factor | **présent** | 1. Voir [CONTINUITY.md](./CONTINUITY.md) |
| Copie de travail propre | **absent** | Suppressions Higgsfield indexées ; autres fichiers modifiés hors index ; `.cursor/` et `docs/CODEMAP.md` non suivis |
| Tag de release | **absent** | Aucun tag listé dans ce inventaire |

## Points demandés

| Sujet | Marque | Constat |
| --- | --- | --- |
| Fichier `LICENSE` MIT | **présent** dans `HEAD` et la copie de travail | Texte MIT, ligne `Copyright (c) 2026 Zilyad Ai`. Workspace Cargo : `license = "MIT"`. `frontend/package.json` : champ `license` **absent** |
| `LICENSE` sur `origin/main` | **absent** | `origin/main` = `4e7558f` ; pas de fichier `LICENSE` dans cet arbre |
| Titularité juridique du copyright | **invérifiable** | La ligne de copyright nomme « Zilyad Ai ». Aucun acte, Kbis, contrat, ou registre n’est dans le dépôt. Le dossier local s’appelle `Zilyad Ai` ; le produit dans le code et le README s’appelle `Zyliad AI` |
| Logos tiers dans `frontend/public/models` | **présent** | 13 fichiers SVG suivis. Provenance et droit d’usage : **invérifiable**. Détail : [ASSETS.md](./ASSETS.md) |
| Images catégories / thèmes | **présent** | 7 JPEG `frontend/public/categories/`, 11 JPEG `frontend/public/themes/`. Provenance : **invérifiable** |
| Kit Higgsfield | **présent** dans `HEAD` | Encore dans `zyliad-ai/main` et `origin/main`. Fichiers **absents** du disque local ; suppressions indexées, **non commitées** |
| Remote `origin` | **présent** | `https://github.com/foulezombie94/ZyliadCode-OFF.git` — `main` = `4e7558f` |
| Remote `zyliad-ai` | **présent** | `https://github.com/foulezombie94/Zyliad-AI.git` — `main` = `9e32e27` |
| Compte organisation GitHub | **absent** | Les deux URL sont sous l’utilisateur `foulezombie94`. Aucune org n’apparaît dans les remotes |
| Projet Supabase référencé | **présent** | Auth, tables, Storage. Nom live cité dans [DATABASE.md](./DATABASE.md) : `ZILAD`. URL et clé publishable aussi en repli codé dans `backend/crates/core/src/config.rs`. Valeurs non reproduites ici |
| Accès console / titulaire Supabase | **invérifiable** | Le dépôt ne contient ni identifiant de compte, ni preuve d’organisation |
| Hôte de déploiement | **absent** | Pas de Dockerfile, Compose, Fly, Render, Vercel, Kubernetes, ni URL de production. Voir [DEPLOY.md](./DEPLOY.md) |
| Bus factor 1 | **présent** | Un auteur Git ; pas de `CONTRIBUTORS`, `AUTHORS`, ni `NOTICE` |

## Écart entre les deux remotes GitHub

Les deux dépôts répondent en lecture publique (pages GitHub joignables sans authentification au moment de l’inventaire). Leur contenu **n’est pas** le même.

| | `origin` (`ZyliadCode-OFF`) | `zyliad-ai` (`Zyliad-AI`) |
| --- | --- | --- |
| `main` | `4e7558f` | `9e32e27` |
| `LICENSE` | **absent** | **présent** |
| `docs/`, `.github/`, `scripts/` | **absent** | **présent** |
| Kit `_higgsfield-ui-kit/` | **présent** (17 fichiers) | **présent** (17 fichiers) |
| `frontend/` | gitlink `160000` vers `0eaf7b4092d22f887ddf3332efde6c039c18f62d` | arbre de fichiers normal |
| `.gitmodules` | **absent** | **absent** |
| Objet du commit frontend pointé | **absent** en local (`git cat-file` échoue) | sans objet |

Conséquence : cloner `origin` seul ne restitue pas le frontend actuel. Le remote suivi par la branche locale est `zyliad-ai`.

Les pages GitHub n’affichent pas de badge de licence détectée dans le contenu récupéré. Détection GitHub de la licence : **invérifiable** au-delà de cette observation.

## Licence du code

Le texte MIT est **présent**. Cela décrit une permission de copie du logiciel **si** le donneur de licence a le droit de l’accorder. Ce droit est **invérifiable** ici.

Le MIT du fichier `LICENSE` ne couvre pas automatiquement :

- les marques et logos des fournisseurs de modèles ;
- les JPEG de catégories et de thèmes ;
- les captures et textes du kit Higgsfield ;
- les polices système Windows utilisées au runtime (`georgia.ttf`, `Arial`) ;
- les comptes cloud (GitHub, Supabase, fournisseurs IA).

Fichiers d’attribution tiers (`NOTICE`, liste SPDX du dépôt) : **absent**.

## Secrets et identifiants dans le code

| Élément | Marque | Constat |
| --- | --- | --- |
| `.env.example` | **présent** | Placeholders uniquement |
| `backend/.env` suivi par Git | **absent** | Fichier local **présent**, ignoré par `.gitignore` |
| `frontend/.env.local` suivi par Git | **absent** | Fichier local **présent**, ignoré |
| Repli URL Supabase dans `config.rs` | **présent** | Codé en dur si les variables d’environnement manquent |
| Repli clé publishable dans `config.rs` | **présent** | Codé en dur ; valeur non reproduite |
| `SUPABASE_SECRET_KEY` dans le code source | **absent** | Lue uniquement depuis l’environnement |
| Clé service dans `backend/.env` local | **absent** | Variable présente, valeur vide au moment de l’inventaire |
| Clés fournisseurs IA dans `backend/.env` local | **absent** | Noms `OPENAI_*`, `GEMINI_*`, etc. non renseignés dans ce fichier |

Les replis codés dans `config.rs` lient le binaire à un projet Supabase précis même sans fichier `.env`. Rotation et restriction de cette clé : hors dépôt, **invérifiable**.

## Données et schéma

| Élément | Marque | Constat |
| --- | --- | --- |
| `backend/supabase/core_schema.sql` | **présent** | Instantané SQL, pas un dump de données |
| `backend/supabase/editor_schema.sql` | **présent** | Tables éditeur, RPC, bucket `editor` |
| `backend/supabase/rls_checks.sql` | **présent** | Contrôles SQL |
| Runner de migration automatique | **absent** | Voir [MIGRATIONS.md](./MIGRATIONS.md) |
| Dump Postgres / export Storage dans le dépôt | **absent** | |
| Sauvegarde automatisée | **absent** | Voir [RESTORE.md](./RESTORE.md) |
| Buckets live `chat-attachments` et `chat-avatars` | **présent** selon [DATABASE.md](./DATABASE.md) | Hors fichiers SQL du dépôt. Contenu live : **invérifiable** depuis Git |

Le commit publié `HEAD` (`9e32e27`) a encore un README qui niait `core_schema.sql`. L’arbre de travail local a corrigé README / INSTALL / ONBOARDING / PRODUCT. Tant que ce n’est pas commité, un clone de `zyliad-ai/main` voit encore l’ancienne contradiction.

## Exploitation

Trois processus locaux : frontend Next.js, `zyliad-api`, `zyliad-worker`. FFmpeg requis. Voix de secours et polices de rendu : Windows. CI GitHub Actions : **présente** sur `zyliad-ai` ; elle compile et teste, elle ne déploie pas.

Hôte, DNS, certificat, monitoring, compte de facturation cloud : **absent** du dépôt.

## Ce qu’un transfert devrait encore établir hors dépôt

Ces points restent **invérifiables** avec le seul Git :

1. Qui peut céder le code, le nom commercial, et les fichiers visuels.
2. Qui contrôle le compte GitHub `foulezombie94` et les deux dépôts.
3. Qui contrôle le projet Supabase live et les données utilisateurs.
4. Licences ou autorisations pour logos, JPEG, captures Higgsfield.
5. Existence de comptes fournisseurs IA, R2, Stripe, Sentry (noms seulement dans `.env.example` ; Stripe, Anthropic et Sentry y sont marqués non lus par le code actuel).

Documents liés : [ASSETS.md](./ASSETS.md), [ACCOUNTS.md](./ACCOUNTS.md), [CONTINUITY.md](./CONTINUITY.md).
