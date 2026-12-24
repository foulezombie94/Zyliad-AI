# Comptes — inventaire

Comptes et services **référencés** par le dépôt ou la copie locale au 24 décembre 2026. Ce fichier ne liste aucun mot de passe, jeton, clé secrète, ni URL de projet complète. Légende : [DUE_DILIGENCE.md](./DUE_DILIGENCE.md).

Aucun compte organisation n’est inventé. Quand le dépôt ne montre qu’un utilisateur GitHub ou un nom de projet, c’est tout ce qui est écrit.

## GitHub

| Élément | Marque | Constat |
| --- | --- | --- |
| Remote `origin` | **présent** | `https://github.com/foulezombie94/ZyliadCode-OFF.git` |
| Remote `zyliad-ai` | **présent** | `https://github.com/foulezombie94/Zyliad-AI.git` |
| Branche locale `main` | **présent** | Suit `zyliad-ai/main` |
| Utilisateur GitHub dans les URL | **présent** | `foulezombie94` |
| Organisation GitHub | **absent** | Les chemins sont `github.com/foulezombie94/...`, pas une org |
| Compte GitHub distinct « Zyliad » / « Zilyad » | **absent** des remotes | |
| `origin/main` | **présent** | `4e7558f` uniquement |
| `zyliad-ai/main` | **présent** | `9e32e27` |
| Dépôts joignables en lecture publique | **présent** | Pages GitHub des deux dépôts récupérées sans authentification lors de l’inventaire |
| Droits admin, 2FA, collaborateurs, facturation | **invérifiable** | Hors dépôt |
| Titulaire légal du compte `foulezombie94` | **invérifiable** | |
| GitHub Actions | **présent** sur `zyliad-ai` | Workflow CI. Secrets Actions : **invérifiable** |
| GitHub CLI (`gh`) sur la machine d’inventaire | **absent** | Commande introuvable |

`origin` et `zyliad-ai` ne sont pas des miroirs à jour l’un de l’autre. Un transfert doit nommer **quel** remote est la source, et traiter l’autre comme copie ancienne ou divergente.

Le gitlink `frontend` de `origin/main` pointe vers le commit `0eaf7b4092d22f887ddf3332efde6c039c18f62d`. Ce commit n’est pas dans le dépôt local. Remote ou dépôt frontend séparé : **invérifiable** (pas de `.gitmodules`, objet absent).

Copie locale `frontend/.git.bak/` : **présente** sur disque, ignorée par `.gitignore`. Contenu et remote éventuel de cette sauvegarde : non ouvert dans cet inventaire.

## Supabase

| Élément | Marque | Constat |
| --- | --- | --- |
| Dépendance produit | **présent** | Auth, Postgres via PostgREST, Storage éditeur |
| Nom de projet live dans la doc | **présent** | [DATABASE.md](./DATABASE.md) : `ZILAD`, Postgres 17 |
| README de `origin/main` | **présent** | Mentionne aussi Supabase (`ZILAD`) |
| Variables `SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_URL` | **présent** | `.env.example` en placeholder ; fichiers locaux avec URL renseignée |
| Variables clé publishable | **présent** | Renseignées en local ; non recopiées |
| `SUPABASE_SECRET_KEY` locale | **présent** comme nom | Valeur vide dans `backend/.env` au moment de l’inventaire |
| Repli URL + clé publishable dans `config.rs` | **présent** | Utilisé si l’environnement est vide. Valeurs non reproduites |
| Fichiers SQL de schéma | **présent** | `backend/supabase/` |
| Historique de migrations hébergé | **présent** selon [MIGRATIONS.md](./MIGRATIONS.md) | Liste de versions dashboard/MCP. Accès pour revérifier : **invérifiable** ici |
| Compte / organisation Supabase | **invérifiable** | Aucun e-mail de titulaire, aucun identifiant d’org dans le dépôt |
| Région, plan tarifaire, facturation | **invérifiable** | |
| Utilisateurs Auth live, volume de données | **invérifiable** | |
| Buckets `chat-attachments`, `chat-avatars` | **présent** selon DATABASE.md | Hors schéma Zyliad versionné. Compte propriétaire : **invérifiable** |

Sans accès au tableau de bord, on ne peut pas confirmer que le projet nommé dans la doc est encore le projet pointé par les variables locales.

## Hébergement et DNS

| Élément | Marque | Constat |
| --- | --- | --- |
| Hôte de production | **absent** | [DEPLOY.md](./DEPLOY.md) |
| Dockerfile / Compose / Fly / Render / Vercel / K8s | **absent** | |
| Nom de domaine, certificat, CDN | **absent** | |
| URL publique d’API ou de frontend | **absent** | Défauts locaux `localhost:3000` et `localhost:8080` |
| Compte Vercel / Cloudflare / autre PaaS | **invérifiable** | Rien dans le dépôt ; l’absence de config n’interdit pas un compte hors Git |

R2 (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY`, `R2_SECRET_KEY`, `R2_BUCKET`) : noms **présents** dans `.env.example` et `Config`. Stockage R2 **non branché** au pipeline. Compte R2 réel : **invérifiable**. Variables R2 dans `backend/.env` local : **absent**.

## Fournisseurs IA et services optionnels

Noms lus par le code, d’après `.env.example` et `Config::from_env()` :

| Variable | Compte fournisseur | Dans `backend/.env` local |
| --- | --- | --- |
| `OPENAI_API_KEY` | **invérifiable** | **absent** |
| `GEMINI_API_KEY` | **invérifiable** | **absent** |
| `ELEVENLABS_API_KEY` | **invérifiable** | **absent** |
| `KLING_API_KEY` | **invérifiable** | **absent** |
| `VEO_API_KEY` | **invérifiable** | **absent** |
| `WEBHOOK_SECRET` | secret local éventuel | **absent** |

Sans ces clés, le runtime documenté produit un film local (FFmpeg, TTS Windows). Les logos UI ne prouvent pas qu’un contrat fournisseur existe.

Noms **présents** dans `.env.example` mais marqués non lus par le code actuel : `DATABASE_URL`, `ANTHROPIC_API_KEY`, `STRIPE_SECRET_KEY`, `SENTRY_DSN`. Comptes Stripe / Anthropic / Sentry : **invérifiable**. `DATABASE_URL` locale : nom **présent**, valeur vide.

## Fichiers d’environnement locaux

| Fichier | Marque | Git |
| --- | --- | --- |
| `.env.example` | **présent** | suivi |
| `backend/.env` | **présent** sur disque | ignoré |
| `frontend/.env.local` | **présent** sur disque | ignoré |
| `.env` à la racine | **absent** | |

`backend/.env` au moment de l’inventaire : `SUPABASE_URL` et `SUPABASE_PUBLISHABLE_KEY` renseignées ; `SUPABASE_SECRET_KEY` et `DATABASE_URL` vides ; `API_BIND`, `STORAGE_DIR`, `FFMPEG_PATH`, `CORS_ORIGIN` renseignées.

`frontend/.env.local` : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_API_URL` renseignées.

Ces fichiers ne doivent pas entrer dans un transfert Git. Leur remise se fait hors dépôt, par un canal séparé.

## Identité Git locale

| Élément | Marque | Constat |
| --- | --- | --- |
| `user.name` local | **présent** | `foulezombie94` |
| Auteur des deux commits | **présent** | même identité GitHub |
| Autres contributeurs | **absent** | |

L’e-mail d’auteur figure dans l’historique Git. Il n’est pas recopié ici.

## Comptes absents du dépôt

Cherchés et non documentés comme comptes actifs :

- organisation GitHub, GitLab, ou autre forge ;
- compte d’hébergement applicatif ;
- registre de conteneurs ;
- outil de monitoring / paging ;
- gestionnaire de mots de passe d’équipe ;
- coffre de secrets CI autre que ce que GitHub Actions pourrait contenir (**invérifiable**).

## Remise minimale des accès

Un transfert opérationnel, s’il a lieu, dépend de comptes **hors** de ce Markdown :

1. Contrôle du compte GitHub `foulezombie94` **ou** transfert explicite des deux dépôts vers un compte convenu (compte cible : non défini ici).
2. Contrôle du projet Supabase live (membres, clés, Auth, Storage, facturation).
3. Copie hors Git des fichiers `.env` si le même projet doit rester branché.
4. Décision sur les replis codés dans `config.rs` (rotation de clé publishable côté Supabase).

Rien de cela n’est prouvé par le clone Git seul. Suite : [CONTINUITY.md](./CONTINUITY.md).
