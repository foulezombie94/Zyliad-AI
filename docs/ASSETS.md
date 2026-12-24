# Actifs — inventaire

Liste des actifs visibles dans le dépôt au 24 décembre 2026. Aucune licence d’actif n’est affirmée au-delà de ce que les fichiers montrent. Voir la légende **présent** / **absent** / **invérifiable** dans [DUE_DILIGENCE.md](./DUE_DILIGENCE.md).

## Code source

| Actif | Marque | Notes |
| --- | --- | --- |
| Sources frontend (`frontend/src`, config Next) | **présent** dans `HEAD` (`zyliad-ai`) | Absentes comme arbre de fichiers sur `origin/main` (gitlink cassé) |
| Sources backend Rust (`backend/`) | **présent** | Workspace `zyliad-api`, `zyliad-worker`, crates `core` / `story` / `providers` / `media` |
| SQL `backend/supabase/` | **présent** | Instantané, pas les données live |
| Documentation `docs/` | **présent** dans `HEAD` | **absente** de `origin/main` |
| CI `.github/workflows/ci.yml` | **présent** dans `HEAD` | **absente** de `origin/main` |
| Scripts `scripts/secret-scan.mjs`, `scripts/validate-sql.mjs` | **présent** dans `HEAD` | **absents** de `origin/main` |
| `LICENSE` MIT | **présent** dans `HEAD` | **absent** de `origin/main`. Titularité : **invérifiable** |
| `NOTICE` / `AUTHORS` / `CONTRIBUTORS` | **absent** | |

Le MIT s’applique au texte du fichier `LICENSE`. Il ne prouve pas que « Zilyad Ai » est une personne morale, ni que tous les fichiers du dépôt sont des œuvres originales du même auteur.

## Logos de modèles (`frontend/public/models`)

Treize SVG suivis par Git dans `HEAD`. L’UI les affiche via `frontend/src/lib/pipeline-models.ts` et `frontend/src/components/ModelLogo.tsx`. Plusieurs modèles listés dans l’UI ne sont **pas** branchés au runtime (voir [PRODUCT.md](./PRODUCT.md)).

| Fichier | Marque fichier | Signe visible | Provenance / licence |
| --- | --- | --- | --- |
| `claude.svg` | **présent** | `<title>Claude</title>` | **invérifiable** |
| `deepseek.svg` | **présent** | logo DeepSeek | **invérifiable** |
| `elevenlabs.svg` | **présent** | `<title>ElevenLabs</title>` | **invérifiable** |
| `grok.svg` | **présent** | `<title>Grok</title>` | **invérifiable** |
| `happyhorse.svg` | **présent** | `<title>HappyHorse</title>` | **invérifiable** |
| `kling.svg` | **présent** | logo Kling | **invérifiable** |
| `nanobanana.svg` | **présent** | logo Nano Banana | **invérifiable** |
| `native-audio.svg` | **présent** | `<title>Audio natif</title>` | **invérifiable** (auteur du fichier non documenté) |
| `openai.svg` | **présent** | logo OpenAI | **invérifiable** |
| `qwen.svg` | **présent** | logo Qwen | **invérifiable** |
| `seedance.svg` | **présent** | logo Seedance | **invérifiable** |
| `veo.svg` | **présent** | logo Veo | **invérifiable** |

Aucun de ces SVG n’est accompagné d’un fichier de licence, d’une URL source, ou d’une mention d’autorisation. Les titres SVG identifient des produits tiers ; ils ne constituent pas une licence.

`origin/main` : ces fichiers sont **absents** de l’arbre racine (le frontend n’y est pas un dossier).

## Images catégories et thèmes

Fichiers suivis dans `HEAD`, servis par `frontend/src/lib/categories.ts` et `frontend/src/lib/themes.ts`.

| Dossier | Fichiers | Marque |
| --- | --- | --- |
| `frontend/public/categories/` | `characters.jpg`, `content.jpg`, `edit.jpg`, `production.jpg`, `series.jpg`, `story.jpg`, `video.jpg` | **présent** |
| `frontend/public/themes/` | `animals.jpg`, `anime.jpg`, `clay.jpg`, `explainer.jpg`, `fruit.jpg`, `horror.jpg`, `micro-drama.jpg`, `objects.jpg`, `pov.jpg`, `realistic.jpg`, `vlog.jpg` | **présent** |

Constat technique commun : en-tête JFIF, commentaire d’encodeur `Lavc63.24.100` (réencodage FFmpeg / libavcodec). Pas de champ auteur, copyright, ou banque d’images lisible dans cet en-tête.

| Question | Marque |
| --- | --- |
| Fichiers présents dans `HEAD` | **présent** |
| Auteur, date de prise de vue, prompt, ou banque source | **invérifiable** |
| Licence (stock, génération IA, œuvre originale, capture) | **invérifiable** |
| Mention d’attribution dans le dépôt | **absent** |

`story.jpg` est **présent** dans Git. Aucune référence `story.jpg` n’apparaît dans `frontend/src` au moment de l’inventaire.

## Favicon

| Actif | Marque | Notes |
| --- | --- | --- |
| `frontend/src/app/favicon.ico` | **présent** | Binaire. Auteur et licence : **invérifiable** |

## Kit Higgsfield

Dossier `_higgsfield-ui-kit/higgsfield-ui-kit/`.

| État | Marque | Constat |
| --- | --- | --- |
| Fichiers sur le disque local | **absent** | Aucun fichier `*higgs*` trouvé dans la copie de travail |
| Suppressions Git | **présent** | 17 suppressions **indexées**, non commitées |
| Présence dans `HEAD` (`zyliad-ai/main` = `9e32e27`) | **présent** | Toujours dans l’arbre publié |
| Présence dans `origin/main` (`4e7558f`) | **présent** | Introduit au premier commit |
| Présence dans l’historique Git | **présent** | Un `checkout` de `HEAD` restaure le kit |

Contenu encore dans `HEAD` :

- `README.md`, `DESIGN_SYSTEM.md`, `PROMPT_HIGGSFIELD_UI.md`
- 14 PNG : `images/01-home-explore-feed.png` … `images/14-live-cinema-studio-2026.png`

Le README du kit, lu depuis `HEAD`, décrit une reproduction de l’esthétique de Higgsfield AI, des tokens CSS extraits de `higgsfield.ai`, et 14 captures d’écran UI. Fichier de licence du kit : **absent**. Autorisation de copier le site, les captures, ou les tokens : **invérifiable**.

Tant que les suppressions ne sont pas commitées **et** poussées, un clone de `zyliad-ai` ou de `origin` contient encore le kit. Même après un commit de suppression, les blobs restent dans l’historique Git.

Le kit n’est pas référencé par le code applicatif actuel (aucune occurrence `higgsfield` dans les sources suivies hors ce dossier, au moment de l’inventaire).

## Polices et runtime média

| Actif | Marque | Notes |
| --- | --- | --- |
| Geist / Geist Mono via `next/font/google` | **présent** | Chargées par `frontend/src/app/layout.tsx`. Fichiers de police versionnés dans le dépôt : **absent** (hors caches `node_modules` / `.next`) |
| `C:/Windows/Fonts/georgia.ttf` | hors dépôt | Requis selon README pour textes de plans et portraits. Licence de redistribution : **invérifiable** ici ; fichier non vendu dans Git |
| Police `Arial` (sous-titres éditeur) | hors dépôt | Même remarque |
| FFmpeg / ffprobe | hors dépôt | Outils externes. Présence sur une machine cible : **invérifiable** depuis Git |
| Musique intégrée dans `frontend/public` | **absent** | L’utilisateur peut importer un fichier audio ; rien n’est livré dans `public/` |

## Dépendances logicielles

| Actif | Marque | Notes |
| --- | --- | --- |
| `frontend/package.json` + `pnpm-lock.yaml` | **présent** | Next, React, Supabase JS, etc. Licences amont : celles des paquets, non recopiées ici |
| `backend/Cargo.toml` + lock | **présent** | `license = "MIT"` au niveau workspace |
| Inventaire SPDX généré | **absent** | |

## Données utilisateurs et médias générés

| Actif | Marque | Notes |
| --- | --- | --- |
| `STORAGE_DIR` / `storage/` | hors Git | `.gitignore` exclut `storage/` et `backend/storage/`. Contenu d’une machine : **invérifiable** pour un tiers qui ne reçoit que le dépôt |
| Base Supabase live | hors Git | Schéma snapshot **présent** ; lignes live **invérifiables** sans accès projet |
| Buckets Storage | hors Git | Noms documentés dans [DATABASE.md](./DATABASE.md) |

## Nom et marques du produit

| Signe | Marque | Notes |
| --- | --- | --- |
| Dossier local `Zilyad Ai` | **présent** | |
| Produit « Zyliad AI » (README, UI, crates) | **présent** | |
| Copyright LICENSE « Zilyad Ai » | **présent** | |
| Projet base « ZILAD » ([DATABASE.md](./DATABASE.md)) | **présent** | |
| Dépôt marque / nom commercial | **invérifiable** | Aucun justificatif dans le dépôt |

Les graphies divergent. Aucun document du dépôt n’établit quel signe est déposé.

## Synthèse provenance

| Famille | Fichiers | Droit d’usage documenté |
| --- | --- | --- |
| Code applicatif + MIT | **présent** | Texte MIT **présent** ; pouvoir de licencier **invérifiable** |
| Logos SVG tiers | **présent** | **invérifiable** |
| JPEG catégories / thèmes | **présent** | **invérifiable** |
| Kit Higgsfield | **présent** dans Git | **invérifiable** |
| Favicon | **présent** | **invérifiable** |

Pour les comptes liés à ces actifs : [ACCOUNTS.md](./ACCOUNTS.md).
