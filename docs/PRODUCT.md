# Produit

Zyliad AI est un studio web pour passer d’un prompt à un film court, puis monter le résultat. L’interface publique présente un studio créatif multi-modèles. Cette page décrit ce que le code fait réellement.

## Parcours utilisateur

1. Accueil `/`, inscription `/signup`, connexion `/login` (Supabase e-mail / mot de passe).
2. Les routes `/studio/*` exigent une session.
3. `/studio` liste le workspace, les crédits et les projets.
4. Langue FR/EN via le sélecteur (stockage local `zyliad-locale`).

À l’inscription, le trigger SQL `handle_new_user` (défini dans `backend/supabase/core_schema.sql`) crée le profil, le workspace personnel et accorde **120** crédits. Le schéma métier et le schéma éditeur se trouvent dans `backend/supabase/` ; ordre d’application : [MIGRATIONS.md](MIGRATIONS.md).

Catégories studio (`frontend/src/lib/categories.ts`) :

- Séries — `/studio/series`
- Création vidéo — `/studio/video`
- Production — `/studio/production`
- Éditeur — `/studio/edit`
- Personnages — `/studio/characters`
- Bibliothèque de contenu — `/studio/content`

Ask : `/studio/ask`. Crédits : `/studio/credits` et réglages. `/studio/new` redirige vers la production. `/studio/story` redirige vers `/studio`.

## Production d’un film

Depuis Production, Vidéo, Contenu, Ask ou un épisode de série :

- Prompt validé (12 à 4000 caractères, modération)
- Format `vertical` (9:16, 1080×1920), `horizontal` (16:9, 1920×1080) ou `square` (1:1, 1080×1080)
- Durée : défaut API 30 s ; l’UI production propose 18, 24, 30, 48, 60
- Thème optionnel ajouté au prompt (`Univers visuel : …`) : realistic, fruit, anime, horror, clay, animals, objects, micro-drama, pov, vlog, explainer
- Musique optionnelle (fichier MP3/WAV/M4A/AAC/OGG, 15 Mo, 10 min) ; ffprobe lit la durée

Étapes backend typiques : planification, écriture, contrôle narratif, storyboard, plans, contrôle, audio, assemblage, export. Le client suit `progress_completed` / `current_step` (SSE ou rechargement).

Sans clés fournisseurs, le film est local : scénario structuré (LLM cloud si clé, sinon moteur local), plans FFmpeg avec texte, voix TTS, mixage, MP4 sur disque.

Sur la page projet : lecture, annulation, réassemblage, régénération d’un plan. L’API expose aussi `PATCH /v1/generations/{id}/shots/{shot_id}` (dialogue / action) et `POST /v1/generations/{id}/edit` ; la page projet n’appelle pas ces deux routes. Le montage complet passe par `/studio/edit`.

## Crédits

Un compte créé après application de `core_schema.sql` reçoit 120 crédits via `handle_new_user` (`credit_ledger`, type `grant`, clé d’idempotence `signup-grant-…`).

Une génération de projet ou d’épisode exige un solde d’au moins 24 et réserve 24 crédits. Le grand livre est visible dans l’UI. Aucun parcours d’achat n’est implémenté dans le backend de ce dépôt.

## Séries et personnages

- Créer une série, attacher des personnages, écrire des épisodes, prévisualiser, générer un épisode (même coût 24, durée projet 30 s)
- Mémoire de série modifiable
- Personnages : création, édition, suppression, portrait FFmpeg (photo de référence normalisée, ou portrait dessiné à partir de la description)

## Ask

`POST /v1/ask` interprète l’intention (aide, crédits, listes, création de personnage, lancement de production, etc.) et peut créer un projet / une génération. Le sélecteur de pipeline est renvoyé dans la réponse ; il ne change pas les providers runtime. Une génération lancée depuis Ask n’envoie pas de `image_model`.

## Éditeur

`/studio/edit` : timeline multi-pistes (vidéo, image, voix, musique, sous-titres), preview, imports, sauvegarde de document, export 720p ou 1080p, 24 ou 30 i/s, ratios 9:16 / 16:9 / 1:1 / 4:5. Transitions, vitesse, volume, fondus, texte.

Stockage :

- médias de **génération** : disque local `STORAGE_DIR`
- médias **éditeur** : bucket Supabase `editor` si `SUPABASE_SECRET_KEY` est définie et que Storage accepte l’upload ; sinon repli disque `STORAGE_DIR/editor-state`

Les tables et le bucket éditeur sont créés par `backend/supabase/editor_schema.sql`, après `core_schema.sql`.

## Modèles UI et providers runtime

Les pickers (Ask, Vidéo, Séries, Personnages) listent notamment :

- LLM : Claude, DeepSeek
- Image : Nano Banana, Nano Banana Pro, Seedream, GPT Image, Wan 2.7
- Vidéo : Grok Imagine, Veo 3.1 Lite/Fast/Quality, Seedance 2 / Fast / Mini, HappyHorse 1.1
- Audio : audio natif, ElevenLabs
- Sous-titres : Whisper

**Ces sélecteurs ne sont pas tous branchés sur les providers runtime.**

Ce que le runtime utilise vraiment :

- LLM : OpenAI si `OPENAI_API_KEY`, sinon Gemini si `GEMINI_API_KEY`, sinon moteur d’histoire local
- Image : toujours le provider local (pas d’appel Nano Banana / Seedream / GPT Image / Wan)
- Vidéo : Kling si `KLING_API_KEY`, sinon Veo si `VEO_API_KEY`, sinon provider local. Le clip livré reste le rendu FFmpeg du plan
- TTS : ElevenLabs si `ELEVENLABS_API_KEY`, sinon voix Windows. Le choix UI « audio natif » ne change pas ce routage
- Sous-titres : incrustés par FFmpeg à partir du storyboard ; pas de transcription Whisper

Les identifiants UI `image_model` / `video_model` sont normalisés et stockés dans `production_plan`, puis recopiés dans les prompts et les lignes `provider_jobs`. Ils ne choisissent pas Kling vs Veo vs local.

L’UI production peut afficher une qualité 480p / 720p / 1080p ; cette valeur n’est pas envoyée dans le corps `generate`. Les dimensions viennent du format du projet.

## Hors périmètre actuel du code

- Paiement Stripe
- Stockage R2 des films
- Providers image cloud
- Whisper, Claude, DeepSeek, Seedance, Grok Imagine, HappyHorse comme backends
- Application automatique du SQL au démarrage (les fichiers `core_schema.sql` et `editor_schema.sql` sont dans le dépôt ; l’application reste manuelle)
