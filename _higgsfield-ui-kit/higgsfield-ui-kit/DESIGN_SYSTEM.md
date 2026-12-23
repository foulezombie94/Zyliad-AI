# Higgsfield AI — Design System & Référence Technique

> Tous les tokens ci-dessous ont été **extraits directement des feuilles de style de production** de `higgsfield.ai` (`--hf-*`) et vérifiés visuellement sur 14 captures d'écran réelles (Novembre–Décembre 2026).

---

## 1. Tokens CSS Officiels (`:root`)

```css
:root {
  /* === PALETTE NEUTRE FROIDE (STUDIO DARK) === */
  --hf-bg-void: #080809;             /* Héros plein écran, fonds vidéo */
  --hf-bg-canvas: #0f1113;           /* Canvas principal du studio */
  --hf-bg-primary: #131416;          /* --hf-color-cool-400 : fond d'app / sidebar */
  --hf-bg-elevated: #18191c;         /* --hf-color-cool-350 : popovers, panneaux élevés */
  --hf-bg-card: #1c1e21;             /* --hf-color-cool-300 : cartes, inputs, prompt dock */
  --hf-bg-secondary: #23262a;        /* --hf-color-cool-250 : boutons secondaires, pills */
  --hf-bg-tertiary: #2a2d32;         /* --hf-color-cool-200 : hover de cartes / pills */
  --hf-bg-elevated-start: #383e46;   /* --hf-color-cool-150 : début de dégradé surface */
  --hf-bg-glass: #23262abf;          /* rgba(35, 38, 42, 0.75) : glassmorphism */

  /* === ACCENT SIGNATURE : ACID LIME === */
  --hf-lime-100: #fbffec;
  --hf-lime-300: #eeffa7;
  --hf-lime-400: #e1fe68;            /* Hover CTA */
  --hf-lime-500: #d1fe17;            /* Accent principal (CTA, brand, icônes actives) */
  --hf-lime-600: #b2d814;            /* Active / pressed */
  --hf-lime-700: #8ead10;
  --hf-lime-alpha-10: #d1fe171a;
  --hf-lime-alpha-15: #d1fe1726;
  --hf-lime-alpha-20: #d1fe1733;

  /* === ACCENTS SECONDAIRES & STATUTS === */
  --hf-brand-pink: #ff005b;          /* Badges promo, tier Max */
  --hf-brand-blue: #0256fe;          /* Info / accents bleus */
  --hf-brand-cyan: #9ce6f3;
  --hf-brand-orange: #ff4f03;
  --hf-brand-yellow: #ffef33;
  --hf-status-success: #2eb844;
  --hf-status-warning: #dfab01;
  --hf-status-danger: #fa0019;

  /* === TEXTES === */
  --hf-text-primary: #ffffff;
  --hf-text-secondary: #828282;
  --hf-text-tertiary: #626262;
  --hf-text-disabled: #484e56;
  --hf-text-on-brand: #1a1a1a;       /* Texte sur bouton #d1fe17 */
  --hf-text-overlay-secondary: #ffffff80;
  --hf-text-overlay-tertiary: #ffffff4d;

  /* === BORDURES === */
  --hf-border-subtle: #ffffff0d;     /* 5% blanc : cartes, séparateurs */
  --hf-border-strong: #ffffff33;     /* 20% blanc : hover, contours actifs */
  --hf-border-default: #ffffff99;    /* 60% blanc : sélection forte */

  /* === TYPOGRAPHIE === */
  --hf-font-display: "Inter Display", "Inter", system-ui, sans-serif;
  --hf-font-sans: "Inter", system-ui, -apple-system, sans-serif;
  --hf-font-grotesk: "Space Grotesk", sans-serif;
  --hf-font-mono: "IBM Plex Mono", ui-monospace, monospace;

  /* === RAYONS (BORDER RADIUS) === */
  --hf-radius-sm: 0.375rem;          /* 6px  : micro-badges */
  --hf-radius-md: 0.5rem;            /* 8px  : petits boutons / pills */
  --hf-radius-lg: 0.75rem;           /* 12px : inputs, tuiles paramètres, CTA */
  --hf-radius-xl: 1rem;              /* 16px : cartes, panneaux */
  --hf-radius-2xl: 1.25rem;          /* 20px : prompt dock, modales */
  --hf-radius-3xl: 1.5rem;           /* 24px : grandes cartes pricing */
  --hf-radius-full: 9999px;

  /* === COURBES D'ANIMATION === */
  --hf-ease-emphasized: cubic-bezier(0.32, 0.72, 0, 1);
  --hf-ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);
  --hf-ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
  --hf-ease-swift: cubic-bezier(0.2, 0, 0, 1);

  /* === DÉGRADÉS SIGNATURE === */
  --hf-grad-glass: linear-gradient(148.9deg, #ffffff0a 22.6%, #ffffff0f 51.3%, #ffffff05 79.9%),
                   linear-gradient(90deg, #23262abf 0%, #23262abf 100%);
  --hf-grad-badge-pink: radial-gradient(ellipse 39.4% 136.5% at 51.6% 117.3%, #ee4596 0%, #ed2d84 50%, #ed1572 100%);
  --hf-grad-badge-blue: radial-gradient(ellipse 39.4% 136.5% at 51.6% 117.3%, #4fc9dc 0%, #32a2ee 50%, #167bff 100%);
  --hf-grad-badge-purple: radial-gradient(ellipse 39.4% 136.5% at 51.6% 117.3%, #ee4596 0%, #bb2dc2 50%, #8815ed 100%);
}

/* Fond à micro-points (Studio / Canvas / Effects) */
.hf-dot-grid {
  background-color: #0f1113;
  background-image: radial-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px);
  background-size: 16px 16px;
}
```

---

## 2. Configuration Tailwind CSS (v4 `@theme`)

```css
@theme {
  --color-hf-void: #080809;
  --color-hf-canvas: #0f1113;
  --color-hf-bg: #131416;
  --color-hf-elevated: #18191c;
  --color-hf-card: #1c1e21;
  --color-hf-surface: #23262a;
  --color-hf-hover: #2a2d32;
  --color-hf-lime: #d1fe17;
  --color-hf-lime-hover: #e1fe68;
  --color-hf-pink: #ff005b;
  --color-hf-muted: #828282;
  --color-hf-subtle: #626262;
  --font-display: "Inter Display", "Inter", sans-serif;
  --font-sans: "Inter", sans-serif;
  --font-mono: "IBM Plex Mono", monospace;
}
```

---

## 3. Anatomie des Composants Clés

| Composant | Règles visuelles exactes |
|---|---|
| **CTA Primaire (Brand)** | `bg-[#D1FE17] hover:bg-[#E1FE68] text-[#1A1A1A] font-semibold rounded-xl px-4 h-11` |
| **Bouton Secondaire** | `bg-[#23262A] hover:bg-[#2A2D32] text-white border border-white/[0.06] rounded-xl` |
| **Carte Studio / Bento** | `bg-[#1C1E21] border border-white/[0.06] hover:border-white/20 rounded-2xl p-4 transition-colors` |
| **Badge `NEW` / `PREMIUM`** | `bg-[#D1FE17] text-[#1A1A1A] text-[10px] font-bold italic uppercase px-1.5 py-0.5 rounded` |
| **Badge Promo** | `bg-[#FF005B] text-white text-[10px] font-bold px-2 py-0.5 rounded-full` |
| **Floating Prompt Dock** | `bg-[#1C1E21]/95 backdrop-blur-xl border border-white/10 rounded-2xl p-3 shadow-2xl` |
| **Tuile Paramètre (2×2)** | `bg-[#1C1E21] hover:bg-[#23262A] border border-white/[0.06] rounded-xl px-3 py-2 flex items-center justify-between` |

---

## 4. Index Annoté des 14 Captures d'Écran (`images/`)

| Fichier | Résolution | Vue & Éléments UI remarquables |
|---|---|---|
| `01-home-explore-feed.png` | 1729×1081 | **Home / Explore** : Bandeau promo Acid Lime en haut, navbar sticky dense, carousel horizontal média-first, grille Bento 2×3 sombre, bannière éditoriale noire. |
| `02-create-video-studio.png` | 1729×1081 | **Studio Vidéo (2 colonnes)** : Sidebar gauche 300px (onglets, carte preset `GENERAL`, upload, prompt, grille paramètres 2×2, CTA `Generate ✨ 80` lime) + canvas droit onboarding 3 étapes. |
| `03-video-model-presets.png` | 1729×1081 | **Navigateur de Presets Vidéo** : Onglets de modèles en haut (`Seedance 2.5 NEW`, `Kling 4.0`, etc.), barre de recherche, cartes portrait 3:4 avec titre uppercase en overlay. |
| `04-effects-motion-presets.png` | 1729×1081 | **Studio Effects / Motion** : Fond noir à grille de micro-points, carte effet (`FLOATING FALL`), slots d'upload structurés (`Character`, `Location`, `Products`), toggle prompt, CTA lime. |
| `05-create-image-studio.png` | 1729×1081 | **Studio Image + Bottom Prompt Dock** : Canvas ultra-épuré, titre bicolore blanc/lime, barre de prompt flottante en bas avec pills de paramètres, stepper `- 1/4 +` et gros bouton `GENERATE` lime. |
| `06-image-model-picker.png` | 1729×1081 | **Popover Model Picker** : Menu flottant sombre au-dessus de la prompt bar avec recherche, section `Featured models`, icônes carrées et badges italiques `NEW` / `PREMIUM` en lime. |
| `07-ai-canvas-workspace.png` | 1729×1081 | **AI Canvas** : Workspace nodal sombre sur grille bleutée à points, titre encadré façon Figma, cartes médias connectées, état vide propre avec CTA blanc pill, galerie de templates. |
| `08-edit-layers-studio.png` | 1729×1081 | **Edit Layers Studio** : Coverflow horizontal de médias décomposés en calques, fond à micro-points, CTA `+ Upload Media` lime, zone `My projects` en bas. |
| `09-community-discovery-grid.png` | 1729×1081 | **Community Discovery** : Sous-navigation communautaire, cadre vidéo cinéma à bordure métallique (`Higgsfield SELECTED`), bouton pill blanc `Watch & Explore`, section `Featured Creators`. |
| `10-ai-image-landing.png` | 1729×1081 | **AI Image Landing** : Visuel cinématographique plein cadre, titre Display uppercase centré, bouton blanc pill, et **prompt composer flottant** superposé directement sur l'image hero. |
| `11-pricing-plans-dark.png` | 1729×1081 | **Pricing (All Plans)** : Bannière promo dégradée lime, toggle Individual/Business + Monthly/Annual, 3 cartes tiers (`Basic` sombre, `Pro` dégradé lime, `Max` dégradé rose/magenta), checkmarks lime. |
| `12-upgrade-modal-overlay.png` | 1729×1081 | **Upgrade Plan Modal** : Modale sombre centrée avec compte à rebours, switch annuel lime, cartes Pro/Max à en-têtes dégradés lumineux et boutons blancs à pills promo roses. |
| `13-live-landing-hero-2026.png` | 1440×900 | **Live `higgsfield.ai` (Déc. 2026)** : Version live actuelle de la page d'accueil avec la nouvelle navbar (`Home, Image, Video, Audio, MCP, Agentic, Studios New...`) et les cartes Bento modèles. |
| `14-live-cinema-studio-2026.png` | 1440×900 | **Live Cinema Studio 4.0 (Déc. 2026)** : Hero minimaliste sur fond à micro-points, logo Display monumental `CINEMA STUDIO 4.0`, CTA lime `Become an AI Director` et style officiel des boutons/modales. |
