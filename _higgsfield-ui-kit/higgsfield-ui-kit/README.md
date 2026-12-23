# Higgsfield AI — Kit UI & Prompt de Recréation

Ce dossier contient tout ce qu'il faut pour **reproduire l'esthétique et l'ergonomie de Higgsfield AI** et les adapter directement à ta propre application.

## Contenu du dossier

- `PROMPT_HIGGSFIELD_UI.md` — **Le prompt maître** (prêt à copier-coller) avec un bloc `[À PERSONNALISER POUR MON APP]` en haut pour l'adapter en 30 secondes à ton projet.
- `DESIGN_SYSTEM.md` — **La fiche technique exacte** : tokens CSS `--hf-*` extraits directement du site `higgsfield.ai`, config Tailwind, anatomie des composants et index des 14 captures.
- `images/` — **14 captures d'écran UI haute résolution** (Home/Explore, Studio Vidéo 2 colonnes, Presets, Effects, Studio Image + Prompt Dock flottant, Model Picker, AI Canvas, Edit Layers, Community, Landing, Pricing, Modale Upgrade, + 2 captures live de décembre 2026).

## Comment l'utiliser efficacement (dans Cursor, Claude, v0, Lovable ou Bolt)

1. Ouvre `PROMPT_HIGGSFIELD_UI.md` et remplis le bloc `[À PERSONNALISER POUR MON APP]` (nom de ton app, onglets, fonctionnalités, stack).
2. Copie-colle le prompt dans ton outil IA.
3. **Glisse-dépose 4 à 5 images de référence** depuis `images/` dans le chat (les plus parlantes pour démarrer) :
   - `01-home-explore-feed.png` (navbar + hub Bento)
   - `02-create-video-studio.png` (workspace Studio 2 colonnes)
   - `05-create-image-studio.png` (prompt dock flottant en bas)
   - `06-image-model-picker.png` (popover sélecteur de modèle)
   - `11-pricing-plans-dark.png` (pricing sombre + dégradés)
4. Donne aussi `DESIGN_SYSTEM.md` à ton agent de code (ex: dans Cursor avec `@DESIGN_SYSTEM.md`) pour qu'il applique les **couleurs hex, typos et courbes d'animation exactes** sans rien inventer.
