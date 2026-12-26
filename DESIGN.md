---
version: alpha
name: Zyliad Studio
description: Design system of Zyliad AI, a video studio with persistent light and dark modes. One lime accent, neutral surfaces, Geist typeface.
colors:
  primary: "#d1fe17"
  on-primary: "#1a1a1a"
  primary-hover: "#e1fe68"
  primary-active: "#b2d814"
  secondary: "#23262a"
  tertiary: "#ff005b"
  error: "#fa0019"
  dark:
    text: "#ffffff"
    text-muted: "#828282"
    text-subtle: "#626262"
    surface: "#0f1113"
    surface-raised: "#131416"
    surface-elevated: "#18191c"
    surface-card: "#1c1e21"
    surface-hover: "#23262a"
    surface-active: "#2a2d32"
    border: "#ffffff0d"
    border-strong: "#ffffff33"
  light:
    text: "#181a17"
    text-muted: "#555b53"
    text-subtle: "#70766e"
    surface: "#f7f8f5"
    surface-raised: "#ffffff"
    surface-elevated: "#ffffff"
    surface-card: "#ffffff"
    surface-hover: "#eff0ec"
    surface-active: "#e4e6e1"
    border: "#181a1717"
    border-strong: "#181a1733"
  sidebar:
    background: "#f8f9f4"
    border: "#ecede8"
    text: "#1c1c19"
    text-muted: "#86877f"
    hover: "#f0f1ec"
    active: "#ebece7"
    logo: "#0b83e6"
typography:
  display-xl:
    fontFamily: Geist
    fontSize: 3rem
    fontWeight: 650
    lineHeight: 1.05
    letterSpacing: -0.04em
  headline-lg:
    fontFamily: Geist
    fontSize: 2.25rem
    fontWeight: 650
    lineHeight: 1.1
    letterSpacing: -0.04em
  headline-md:
    fontFamily: Geist
    fontSize: 1.5rem
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: -0.03em
  body-md:
    fontFamily: Geist
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: Geist
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.5
  label-sm:
    fontFamily: Geist
    fontSize: 0.8125rem
    fontWeight: 500
    lineHeight: 1.3
rounded:
  sm: 0.375rem
  md: 0.5rem
  lg: 0.75rem
  xl: 1rem
  2xl: 1.25rem
  3xl: 1.5rem
  full: 9999px
spacing:
  unit: 0.25rem
  card-gap: 0.75rem
  page-gutter: 1rem
  section-gap: 2.5rem
motion:
  state-change:
    duration: 140ms
    delay: 0ms
    timingFunction: cubic-bezier(0.22, 1, 0.36, 1)
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.32, 0.72, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
---

## Overview

Zyliad AI is a film studio, so the interface reads like an editing room: a deep
charcoal shell in dark mode, paper neutrals in light mode, and one electric-lime
accent reserved for the most important actions and live credits. The product is
a workspace first, so pages open directly into content and tools instead of a
marketing hero; motion is quick and purposeful, never decorative.

The public landing page and studio share the user's saved color mode. The light
editorial palette uses a paper background, ink text (#181a17), muted copy
(#555b53), and blue public actions; the dark palette uses layered charcoal
surfaces and white text. Pixel-art icons (8x8 SVG glyphs) illustrate the
landing modules, while the brand itself is the `ZyliadWordmark` logo: a blue/ink
"Z" emblem followed by the "zyliad" wordmark, reused in the landing header and
footer, the legal pages and the auth header.

## Colors

The palette pairs near-black and paper neutrals with a single lime accent.

- **Primary (#d1fe17):** The lime brand color. Used for the
  single primary action per screen, active navigation state, and credits
  amounts. Never used for body text.
- **On-primary (#1a1a1a):** The text color on lime surfaces; keeps contrast at
  13.9:1.
- **Secondary (#23262a):** Raised surfaces: hover fills, interactive filter
  chips, and secondary buttons.
- **Tertiary (#ff005b):** Reserved for expressive highlights and negative
  ledger amounts; not a general-purpose accent.
- **Error (#fa0019):** Destructive actions and error text only.
- **Dark text group:** Page text is white on every surface. Muted text
  (#828282) is for secondary copy and meets WCAG AA on the page canvas; on
  raised surfaces (#1c1e21, #23262a) prefer white for important metadata,
  since #828282 drops just under 4.5:1 there. Subtle text (#626262) is
  reserved for decorative and disabled text only — never for meaningful
  information.
- **Surfaces and borders:** The page canvas is #0f1113, raised panels
  #131416-#1c1e21, and interactive rows lift to #23262a. Borders are 5%-20%
  white (the default `--hf-border` is #ffffff0d, ~5%) rather than opaque
  grays.

## Typography

One typeface, Geist, loaded with next/font (variable font, so weights like
650 resolve natively) and used across the app.

- **Display sizes** set `font-weight: 650` with tight `-0.04em` tracking for
  hero and section titles; they are the only sizes above 1.5rem.
- **Body text** is Geist Regular at 16px (or 14px for dense studio UI), with
  sentence-case labels.
- **Numerals** use `font-variant-numeric: tabular-nums` on Geist rather than a
  second monospace family; Geist Mono is reserved for code and key hints only.

## Layout

The studio shell is a fixed sidebar rail (232-332px, resizable, 288px
default) plus a scrollable main column; pages use a 16px gutter on mobile and
24-32px on desktop. Cards and panels follow a 4px base scale with 12px gaps
inside grids and 40px section rhythm. Content never sits under the top bar on
scroll. The sidebar is a light warm-gray rail even while the workspace stays
dark, mirroring the Mistral AI Studio console rail (measured on a 1600px
capture): 288px wide with a 1px `#ecede8` right border, `#f8f9f4` surface,
28px blue `#0b83e6` logo tile with a white 8x8 pixel "Z", 56px header,
36px rows on a 38px pitch, 16px Geist labels, 16px pixel-art icons
(16x16 grid from `@pixelitup/react`, animated off, `crispEdges`), 13px gray
section labels, 36px active/hover pills in `#ebece7` / `#f0f1ec`
with 8px corners, a 67px white footer card (`Crédits` + 34x18px five-step
warm pixel meter) and a 36px workspace avatar row whose menu is a white
rounded popover using the same local tokens.

## Elevation & Depth

Depth is tonal, not shadow-heavy. Surfaces step from canvas #0f1113 to cards
#1c1e21 to raised panels #23262a, and a 1px translucent ring (`ring-white/[0.06]`)
separates cards from the background. The only shadow is the soft drop used on
overlays and the lime glow on the primary button hover.

## Shapes

One radius language: 8px for small controls, 12px for buttons and inputs,
16px for cards, 20px for large panels and dialogs. Pills are reserved for
language switches and the promo strip CTA.

The public landing is editorial: squarer controls and pixel-art icons. Pixel
icons are 8x8 grid glyphs rendered as crisp SVG squares (`shape-rendering:
crispEdges`) for module content and accents. The logo itself is the
`ZyliadWordmark` component: the master artwork cropped to its bounds
(`viewBox="186 744 1614 479"`, 3.37:1), two paths only — ink in `currentColor`,
brand blue `#315BFA` — with the "a"/"d" counters cut out via `evenodd`. It is
rendered at 28px tall (`block-size: 1.75rem` on `.zy-wordmark`) and keeps its
natural ratio (`inline-size: auto`) everywhere it appears. On desktop the
landing header is laid out as a Mistral-style ruled grid on a warm `#fbfbf8`
bar: the brand, each nav link and the actions live in full-height cells
separated by 1px `#e4e3de` rules (no dark outline). The pixel-art touch is on
hover/focus: a lime-free **blue pixel block** — `#5b8cff → #315bfa → #1d4ed8`
gradient, notched 6px corners (`clip-path`), pixel bevel and blue drop-shadow —
pops behind the label, which turns white. Below 72rem the header collapses to
brand + Connexion + pixel menu button; the mobile menu lists items as white
blocks that fill with the same blue gradient on hover.

The auth pages (`/login`, `/signup`) are full pixel-art mode on a warm `#fbfbf8`
graph-paper backdrop (28px grid lines + pixel plus marks every 112px). Their
header is a ruled top bar (brand cell, `Accueil`, blue pixel switch button) and
the card is a retro pixel window: 3px ink frame with 12px staircase corners
(`clip-path`), hard 8px ink drop shadow, blue gradient title bar
(`zyliad://connexion` / `zyliad://inscription`) with three pixel squares, and a
white body. Inputs are square 2px-ink fields in Geist Mono (focus turns the
border blue and casts a hard 4px blue shadow); labels and links stay Geist
sans. Buttons reuse the hero pixel button (3px `#1e3a8a` border, blue `#2563eb`
fill, `#60a5fa` / `#1d4ed8` bevel, hard ink shadow, 2px press shift). Decorative
pixel glyphs (a blue 8x8 "Z" and a 7x7 diamond, plus four single bits) float
around the card on desktop only; the card is single-column and centered below.

## Motion & Micro-interaction

Motion is quick and decelerating. Interactive feedback lands in about 140ms
(state-change), panels and dialogs enter in 220ms (surface-enter) with a
slight rise, and exits are faster (surface-exit). Scroll reveals use native
scroll-driven animations (`animation-timeline: view()`) behind `@supports`,
with a static fallback. Nothing loops, and everything honors
`prefers-reduced-motion`.

## Voice & Content Strategy

- **Tone of voice:** Direct, calm, and film-literate. No marketing filler such
  as "seamless" or "reimagined".
- **Capitalization:** Sentence case for labels, buttons, and headings; ALL
  CAPS is reserved for the display hero on the marketing landing page.
- **Terminology:** "Studio" for the app shell, "crédits" for the currency,
  "projet" for a generated film, "série" for a multi-episode story.
- **Button and action labels:** Verb phrases naming the outcome ("Générer",
  "Créer un compte"), never "OK" or "Soumettre".
- **Empty, loading, and error states:** Empty states name what belongs in the
  list and offer a create action; errors state what failed and suggest a next
  step.
- **Numbers and units:** Credits are plain integers ("96 crédits"); video
  equivalence is expressed as videos of 30 s; dates use the locale of the
  user.

## Components

Component tokens reference the palette and type scale above.

```yaml
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.lg}"
    padding: 10px
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-primary-active:
    backgroundColor: "{colors.primary-active}"
  button-secondary:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.dark.text}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.lg}"
    padding: 10px
  page-surface:
    backgroundColor: "{colors.dark.surface}"
    textColor: "{colors.dark.text}"
  card:
    backgroundColor: "{colors.dark.surface-card}"
    textColor: "{colors.dark.text}"
    rounded: "{rounded.xl}"
    padding: 16px
  input-field:
    backgroundColor: "{colors.dark.surface-raised}"
    textColor: "{colors.dark.text}"
    typography: "{typography.body-md}"
    rounded: "{rounded.lg}"
    height: 44px
    padding: 12px
  input-placeholder:
    textColor: "{colors.dark.text-subtle}"
  dialog:
    backgroundColor: "{colors.dark.surface-elevated}"
    textColor: "{colors.dark.text}"
    rounded: "{rounded.xl}"
    padding: 24px
  divider:
    backgroundColor: "{colors.dark.border}"
    height: 1px
  dialog-outline:
    backgroundColor: "{colors.dark.border-strong}"
    rounded: "{rounded.xl}"
  filter-chip:
    backgroundColor: "{colors.dark.surface-active}"
    textColor: "{colors.dark.text}"
    rounded: "{rounded.full}"
    padding: 6px
  sidebar-surface:
    backgroundColor: "{colors.sidebar.background}"
    textColor: "{colors.sidebar.text}"
    typography: "{typography.body-md}"
  sidebar-logo:
    backgroundColor: "{colors.sidebar.logo}"
    rounded: "{rounded.md}"
    size: 28px
  sidebar-row:
    textColor: "{colors.sidebar.text}"
    typography: "{typography.body-md}"
    rounded: "{rounded.md}"
    height: 36px
    padding: 11px
  sidebar-row-hover:
    backgroundColor: "{colors.sidebar.hover}"
  sidebar-divider:
    backgroundColor: "{colors.sidebar.border}"
    height: 1px
  sidebar-row-active:
    backgroundColor: "{colors.sidebar.active}"
    textColor: "{colors.sidebar.text}"
  sidebar-section-label:
    textColor: "{colors.sidebar.text-muted}"
    typography: "{typography.label-sm}"
  muted-text:
    textColor: "{colors.dark.text-muted}"
    typography: "{typography.body-sm}"
  subtle-surface:
    backgroundColor: "{colors.dark.surface-hover}"
```

## Do's and Don'ts

- Do keep exactly one lime primary action per screen.
- Do animate only `transform` and `opacity` for motion.
- Do use sentence case everywhere except the display hero.
- Don't add decorative eyebrows, decorative chips, or numbered prefixes above
  headings; chips are reserved for interactive filters and live status such as
  credits or render state.
- Don't nest cards inside cards; separate groups with whitespace or 1px
  dividers.
- Don't use `transition: all`; name the properties that change.
- Do honor `prefers-reduced-motion` on every animated element.
