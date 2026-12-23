# Prompt Maître — Recréer l'UI de Higgsfield AI (Adaptable à mon App)

> **Mode d'emploi rapide :** Remplis uniquement le bloc `[À PERSONNALISER POUR MON APP]` ci-dessous, puis copie-colle tout ce prompt (à partir de « Tu es un Senior Product Designer… ») dans **Cursor, Claude, v0, Lovable ou Bolt**, en joignant **3 à 5 captures d'écran** du dossier `images/` (recommandé : `01-home-explore-feed.png`, `02-create-video-studio.png`, `05-create-image-studio.png`, `06-image-model-picker.png`, `11-pricing-plans-dark.png`).

---

## [À PERSONNALISER POUR MON APP]

- **Nom de mon app :** `[Ex: NovaStudio / MonApp]`
- **Proposition de valeur (1 phrase) :** `[Ex: La suite créative IA pour générer, éditer et publier des visuels et vidéos en un clic]`
- **Utilisateurs cibles :** `[Ex: Créateurs de contenu, agences, équipes marketing, e-commerçants]`
- **Onglets principaux de la barre de navigation :** `[Ex: Explore, Créer, Studio, Templates, Projets, Tarifs]`
- **Fonctionnalités / Modules clés (3 à 6) :**
  1. `[Ex: Générateur principal avec prompt + paramètres]`
  2. `[Ex: Bibliothèque de presets / styles visuels]`
  3. `[Ex: Espace d'édition / Canvas ou Projets]`
  4. `[Ex: Galerie communautaire / Historique]`
- **Type de contenu affiché dans les cartes & grilles :** `[Ex: Visuels produit, vidéos courtes, maquettes, dashboards, templates…]`
- **Couleur d'accent de ma marque (optionnel) :** `#D1FE17` *(Acid Lime exact de Higgsfield — remplace par ton hex si tu veux garder la structure Higgsfield avec ta propre couleur d'accent)*
- **Stack technique souhaitée :** `[Ex: Next.js (App Router) + React + TypeScript + Tailwind CSS + Lucide Icons + Framer Motion]`

---

## Prompt à copier-coller

Tu es un **Senior Product Designer & Staff Frontend Engineer** spécialisé dans les interfaces de studios créatifs IA ultra-polies (niveau **Higgsfield AI**).

Ta mission : concevoir et coder l'interface complète de **`[NOM DE MON APP]`** en t'inspirant fidèlement du langage visuel, de l'ergonomie, de la densité d'information et de la finition cinématographique de **Higgsfield AI** (`higgsfield.ai`), tout en l'adaptant à 100 % au métier, au wording et aux fonctionnalités de mon application décrites dans le bloc `[À PERSONNALISER POUR MON APP]`.

### 1. Direction Artistique & Identité Visuelle (« Dark Cinema Studio »)

- **Ambiance globale :** Un studio de création sombre, technique, éditorial et orienté média (*media-first*). L'interface s'efface derrière les visuels, avec un contraste net entre des surfaces gris-anthracite froides, des bordures quasi invisibles, une typographie percutante en majuscules condensées pour les titres d'impact, et un **accent néon Acid Lime (`#D1FE17`)** réservé aux actions primaires, états actifs et badges clés.
- **Hiérarchie de fonds (exacte, issue du design system Higgsfield) :**
  - Canvas / fond profond : `#0F1113` (ou `#080809` sur les héros plein écran et galeries)
  - Fond d'application principal : `#131416` (`--hf-color-cool-400`)
  - Surface élevée / panneaux latéraux : `#18191C` (`--hf-color-cool-350`)
  - Cartes / conteneurs / prompt dock : `#1C1E21` (`--hf-color-cool-300`)
  - Boutons secondaires / surface forte : `#23262A` (`--hf-color-cool-250`)
  - État hover / chips actifs : `#2A2D32` (`--hf-color-cool-200`)
  - Glassmorphism flottant (popovers, pills sur média) : `rgba(35, 38, 42, 0.75)` (`#23262ABF`) avec `backdrop-filter: blur(16px)` et reflet subtil `linear-gradient(148.9deg, rgba(255,255,255,0.04) 22%, rgba(255,255,255,0.06) 51%, rgba(255,255,255,0.02) 80%)`
  - Fond de workspace technique (Canvas / Effects / Studio) : grille à micro-points subtils (`radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1px)`, pas de `16px 16px`).
- **Palette d'accents & sémantique :**
  - Accent principal (CTA, texte brand, états actifs, checkmarks) : `#D1FE17` (hover `#E1FE68`, active `#B2D814`, texte sur bouton lime **toujours** `#1A1A1A` en semi-bold/bold — jamais de blanc sur du lime !).
  - Teintes alpha lime pour fonds subtils / halos : `rgba(209, 254, 23, 0.08)` à `0.15`.
  - Accent promo / urgence / tier Max : `#FF005B` et dégradé radial `#EE4596 → #ED2D84 → #ED1572`.
  - Accent secondaire info / bleu : `#0256FE` / `#5B91FE`.
  - Succès : `#2EB844` | Avertissement : `#FFEF33` | Erreur : `#FA0019`.
- **Textes :**
  - Primaire : `#FFFFFF`
  - Secondaire : `#828282` (ou `rgba(255,255,255,0.55)` sur overlay média)
  - Tertiaire / placeholders : `#626262` (ou `rgba(255,255,255,0.30)` sur overlay)
  - Désactivé : `#484E56`
- **Bordures & Rayons :**
  - Bordure subtile par défaut sur cartes/panneaux : `1px solid rgba(255, 255, 255, 0.06)` (`#FFFFFF0D` à `#FFFFFF14`).
  - Bordure renforcée au survol / focus : `1px solid rgba(255, 255, 255, 0.20)` (`#FFFFFF33`).
  - Échelle de border-radius : micro-badges `4px–6px`, boutons & inputs `8px–12px`, cartes & panneaux `16px`, prompt dock flottant & cartes pricing `20px–24px`, pills & switches `9999px`.

### 2. Typographie

- **Titres Display & Hero :** `Inter Display` (fallback `Space Grotesk`, `Inter`), graisse `700–800`, `letter-spacing: -0.02em`, souvent en **UPPERCASE** serré pour les titres de sections studio (`MAKE VIDEOS IN ONE CLICK`, `START CREATING WITH…`) avec un mot-clé mis en valeur en `#D1FE17`.
- **Interface & Corps de texte :** `Inter`, tailles compactes et propres (`12px` pour labels/métadonnées, `13px–14px` pour la nav et les contrôles, `15px–16px` pour les titres de cartes).
- **Données techniques / Paramètres / Compteurs / Crédits :** `IBM Plex Mono` (ou `JetBrains Mono`), `tabular-nums`, idéal pour les ratios (`16:9`), durées (`5s`), résolutions (`1080p`, `2K`), timers et compteurs de crédits (`✨ 80`).

### 3. Architecture des Écrans & Composants Signature à Implémenter

Adapte les vues suivantes aux besoins de mon application en conservant exactement cette structure ergonomique :

#### A. Barre de Navigation Sticky Ultra-Compacte (Hauteur `52px–56px`)
- Fond `#0F1113/90` avec `backdrop-blur-md` et fine bordure inférieure `1px solid rgba(255,255,255,0.06)`.
- **À gauche :** Logo géométrique compact (fond `#D1FE17` ou blanc sur noir) + liens de navigation horizontaux compacts (`13px`, `#828282`, actif en `#D1FE17` ou `#FFFFFF`). Certains liens récents portent un micro-badge `New` (pill sombre `#23262A` ou contour lime `#D1FE17`).
- **À droite :** Icône recherche, accès rapide dossiers/assets, bouton secondaire sombre (ex: `Enterprise` ou `Docs`), lien `Pricing` avec micro-tag promo rose `#FF005B`, et CTA principal pill `Get started` en `#D1FE17` (texte `#1A1A1A`).
- *(Optionnel)* Bandeau d'annonce tout en haut (36px) en dégradé néon ou sombre avec pill CTA noir à droite et bouton fermer.

#### B. Page d'Accueil / Hub « Explore » (Media-First)
- **Carousel Hero Horizontal :** Grandes cartes visuelles `16:10` à bords arrondis `16px`, image/vidéo plein cadre bord à bord, titre majuscule net juste en dessous (avec accent lime sur les nouveautés) et courte description grise d'une ligne.
- **Grille Bento d'accès rapide (2×3 ou 1+2×3) :** Une grande carte promo/mise en avant à gauche + 6 cartes compactes `#1C1E21` à droite, chacune avec : icône minimaliste en haut à gauche, titre blanc, micro-badge `FREE` ou `New` en `#D1FE17`, et sous-titre 1 ligne en `#828282`.
- **Bannière Éditoriale Pleine Largeur :** Fond noir pur `#080809`, grand titre centré à fort contraste, sous-titre court, duo de boutons (primaire `#D1FE17` + secondaire `#1C1E21` bordure subtile).

#### C. Workspace « Studio » 2 Colonnes (Le cœur produit)
- **Sidebar gauche fixe (`300px–320px`, fond `#131416`, bordure droite `1px solid rgba(255,255,255,0.06)`, scrollable) :**
  1. **Onglets de mode en haut :** 2 à 3 onglets texte compacts avec soulignement blanc/lime sur l'onglet actif.
  2. **Carte Preset Visuelle :** Miniature horizontale `16:9` arrondie (`12px`) avec visuel plein cadre, titre en gras en bas à gauche (ex: nom du style/preset en `#D1FE17` + modèle dessous) et bouton pill translucide `Change` en haut à droite.
  3. **Segmented Control :** Bascule 2 options dans une pill sombre `#1C1E21` (ex: `Mode A | Mode B`).
  4. **Zone d'upload / références :** Conteneur `#1C1E21` avec icônes centrées, drag & drop, ou grille 2 colonnes de slots structurés avec tag `Optional`.
  5. **Zone Prompt :** Textarea sombre `#1C1E21`, placeholder conversationnel, et mini-pills d'outils en bas du champ (ex: `@ Elements`, toggles rapides).
  6. **Sélecteur de Modèle :** Ligne cliquable `#1C1E21` affichant le nom du modèle + icône + chevron `>`.
  7. **Grille de Paramètres 2×2 :** 4 tuiles compactes `#1C1E21` (label muted `11px` en haut, valeur blanche `13px` en bas + chevron `>` — ex: Durée, Ratio, Qualité, Format).
  8. **CTA Sticky en bas de sidebar :** Bouton pleine largeur `#D1FE17`, texte `#1A1A1A` bold, hauteur `44px`, `rounded-xl`, affichant l'action + coût/crédits (ex: `Generate ✨ 80`).
- **Canvas principal à droite (fluide, fond `#0F1113` ou grille à micro-points) :**
  - Top bar interne discrète avec pills `History` et `How it works`.
  - État vide éditorial (jamais triste !) : grand titre uppercase + 3 cartes visuelles illustrant le workflow en 3 étapes, ou galerie de résultats générés en masonry/grille.
  - Lorsqu'on clique sur `Change` (preset), le canvas droit se transforme en **navigateur de presets** : barre d'onglets horizontale des modèles avec tags `NEW` + barre de recherche + grille de cartes visuelles portrait `3:4` avec titre uppercase en bas à gauche.

#### D. Studio Minimaliste avec « Floating Bottom Prompt Dock »
- Idéal pour une vue de création rapide : canvas presque entièrement dédié au contenu généré (ou état vide centré avec éventail de cartes inclinées + titre bicolore blanc/`#D1FE17`).
- **Dock de Prompt flottant ancré en bas (centré, `max-w-3xl`, `bg-[#1C1E21]/95`, `backdrop-blur-xl`, `border border-white/10`, `rounded-2xl`, ombre portée profonde) :**
  - En haut : textarea sans bordure interne, fluide.
  - En bas à gauche : boutons icônes (`+`, `@`) + pills de paramètres cliquables (`bg-[#23262A]`, `hover:bg-[#2A2D32]`, `rounded-lg`) pour Modèle, Ratio, Qualité, Résolution, et stepper `- 1/4 +`.
  - À droite : gros bouton carré-arrondi (`rounded-xl`) en `#D1FE17` avec texte `GENERATE` en majuscules noires + coût.
- **Popover « Model Picker » flottant :** S'ouvre juste au-dessus de la pill modèle (`bg-[#18191C]/95`, `backdrop-blur-xl`, `border border-white/10`, `rounded-2xl`, `w-[360px]`). Contient un champ `Search...` en haut, section `✦ Featured`, et une liste d'items avec icône carrée `32x32`, nom du modèle, badge italique `NEW` ou `PREMIUM` en `#D1FE17` (texte noir), et sous-titre descriptif 1 ligne en `#828282`.

#### E. Pricing & Modales Sombres (Si pertinent pour mon app)
- Cartes 3 tiers sur fond `#131416` :
  - Tier **Basic** : en-tête sombre neutre `#1C1E21`, bouton blanc `#FFFFFF` texte noir.
  - Tier **Pro** (recommandé) : en-tête dégradé lumineux Acid Lime (`#D1FE17 → #829B19`), bouton blanc avec pill promo `#FF005B` intégrée.
  - Tier **Max** : en-tête dégradé magenta/rose néon (`#FF005B → #ED1572 → #8815ED`).
- Liste de fonctionnalités en dessous avec puces check rondes en `#D1FE17` et arborescence fine pour les quotas.

### 4. Micro-Interactions, Animations & Responsive

- **Courbes d'animation (issues de Higgsfield) :**
  - Transitions principales : `cubic-bezier(0.32, 0.72, 0, 1)` (`250ms–350ms`).
  - Entrées de modales / popovers : `cubic-bezier(0.16, 1, 0.3, 1)` avec léger `translateY(6px) scale(0.98) → none`.
- **Survols (Hover states) :**
  - Cartes média : léger zoom image `scale(1.03)` dans un conteneur `overflow-hidden`, apparition douce des actions rapides (favori, télécharger, réutiliser le prompt).
  - Cartes Bento / paramètres : transition de fond `#1C1E21 → #23262A` et bordure `white/6 → white/20`.
  - Bouton CTA Lime : passage `#D1FE17 → #E1FE68` + subtil glow `0 0 20px rgba(209, 254, 23, 0.25)`.
- **Responsive :**
  - Desktop `≥1280px` : sidebar Studio `300px` + canvas fluide, grilles 3–4 colonnes.
  - Tablette / Mobile : sidebar convertie en tiroir coulissant (drawer) ou panneau inférieur, navbar condensée avec menu burger, prompt dock pleine largeur avec paramètres scrollables horizontalement.

### 5. Anti-Patterns — Ce qu'il faut ABSOLUMENT éviter

- **Ne PAS** faire un template SaaS générique (pas de dégradés bleu/violet clichés sur fond slate-900, pas de cartes blanches, pas de grosses ombres floues partout).
- **Ne PAS** surcharger l'interface de texte marketing verbeux : privilégie des titres courts, nerveux, visuels, et laisse les médias respirer.
- **Ne PAS** mettre du texte blanc sur le bouton `#D1FE17` (contraste illisible) : utilise **toujours** `#1A1A1A` ou `#0A0A0A`.
- **Ne PAS** abuser de la couleur `#D1FE17` sur de grandes surfaces de fond : elle doit rester un **accent électrique** (CTA, badges, mots-clés, indicateurs actifs) sur un océan de noirs/gris froids (`#0F1113`–`#23262A`).
- **Ne PAS** utiliser de bordures épaisses ou grises opaques : garde des hairlines translucides (`rgba(255,255,255,0.06)`).

### 6. Référence aux Captures d'Écran Jointes (`images/`)

Utilise les captures d'écran jointes comme référence visuelle directe pour chaque zone :
- `01-home-explore-feed.png` & `13-live-landing-hero-2026.png` → Structure de la **navbar sticky**, du **carousel média horizontal** et de la **grille Bento 2×3** de fonctionnalités.
- `02-create-video-studio.png` → Architecture exacte de la **sidebar Studio gauche (300px)** (onglets, carte preset, upload, prompt, grille paramètres 2×2, bouton `Generate` lime) + **canvas droit**.
- `03-video-model-presets.png` → **Navigateur de presets** inline avec onglets de modèles, tags `NEW` et cartes portrait 3:4.
- `04-effects-motion-presets.png` → **Fond à grille de micro-points** et slots d'upload structurés (`Optional`).
- `05-create-image-studio.png` → **Floating Bottom Prompt Dock** minimaliste avec stepper et gros bouton `GENERATE` lime.
- `06-image-model-picker.png` → **Popover flottant de sélection de modèle** avec recherche, icônes carrées et badges `NEW` / `PREMIUM`.
- `07-ai-canvas-workspace.png` & `08-edit-layers-studio.png` → Écrans d'espace créatif avancé (Canvas nodal, coverflow de médias, états vides soignés).
- `09-community-discovery-grid.png` & `10-ai-image-landing.png` → Mise en scène plein écran **media-first** et prompt flottant superposé sur un visuel hero.
- `11-pricing-plans-dark.png` & `12-upgrade-modal-overlay.png` → **Cartes de tarification sombres** avec en-têtes dégradés Acid Lime / Magenta et modale d'upgrade.
- `14-live-cinema-studio-2026.png` → Typographie Display monumentale sur fond à grille de points et style des boutons/notices.

Commence par mettre en place les tokens CSS/Tailwind exacts, puis construis les composants réutilisables et les écrans complets avec des données réalistes (et de beaux visuels de démonstration) adaptés à mon application.
