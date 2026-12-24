export type ThemeId =
  | "fruit"
  | "anime"
  | "horror"
  | "clay"
  | "animals"
  | "realistic"
  | "objects"
  | "micro-drama"
  | "pov"
  | "vlog"
  | "explainer";

export type ThemeOption = {
  id: ThemeId;
  name: string;
  hintFr: string;
  hintEn: string;
  prompt: string;
};

export const THEMES: ThemeOption[] = [
  {
    id: "fruit",
    name: "AI Fruit Drama",
    hintFr: "Fruits anthropomorphes, disputes, romances et mini-séries.",
    hintEn: "Anthropomorphic fruit, fights, romance, and mini-series.",
    prompt:
      "Univers visuel : AI Fruit Drama. Fruits anthropomorphes, disputes, romances, personnalités marquées, mini-série.",
  },
  {
    id: "anime",
    name: "Anime AI",
    hintFr: "Personnages anime, combats, transformations et fantasy.",
    hintEn: "Anime characters, fights, transformations, and fantasy.",
    prompt:
      "Univers visuel : Anime AI. Personnages anime, combats, transformations, fantasy, histoires en épisodes.",
  },
  {
    id: "horror",
    name: "AI Horror",
    hintFr: "Créatures, suspense, paranormal et retournements.",
    hintEn: "Creatures, suspense, paranormal stories, and twists.",
    prompt:
      "Univers visuel : AI Horror. Histoires effrayantes, créatures, suspense, paranormal, retournements.",
  },
  {
    id: "clay",
    name: "Claymation",
    hintFr: "Pâte à modeler, stop-motion et décors miniatures.",
    hintEn: "Clay characters, stop-motion, and miniature sets.",
    prompt:
      "Univers visuel : Claymation. Personnages en pâte à modeler, animation stop-motion, décors miniatures.",
  },
  {
    id: "animals",
    name: "AI Animals",
    hintFr: "Animaux qui parlent, aventures et rôles humains.",
    hintEn: "Talking animals, adventures, and human roles.",
    prompt:
      "Univers visuel : AI Animals. Animaux qui parlent, aventures, rôles humains, histoires.",
  },
  {
    id: "realistic",
    name: "AI Realistic",
    hintFr: "Personnages photoréalistes, mini-films et drames.",
    hintEn: "Photoreal characters, short films, and human drama.",
    prompt:
      "Univers visuel : AI Realistic. Personnages photoréalistes, mini-films, scènes cinématographiques, drames humains.",
  },
  {
    id: "objects",
    name: "AI Object Characters",
    hintFr: "Objets du quotidien personnifiés qui prennent vie.",
    hintEn: "Everyday objects brought to life as characters.",
    prompt:
      "Univers visuel : AI Object Characters. Objets du quotidien personnifiés : téléphones, aliments, meubles, accessoires.",
  },
];

export const FORMAT_THEMES: ThemeOption[] = [
  {
    id: "micro-drama",
    name: "Micro-Drama",
    hintFr: "Épisodes courts, cliffhangers et relations intenses.",
    hintEn: "Short episodes, cliffhangers, and intense relationships.",
    prompt:
      "Univers visuel : Micro-Drama. Épisodes courts, cliffhangers, relations intenses, rythme TikTok.",
  },
  {
    id: "pov",
    name: "POV & What If",
    hintFr: "Point de vue immersif et scénarios alternatifs.",
    hintEn: "Immersive point of view and alternate scenarios.",
    prompt:
      "Univers visuel : POV & What If. Point de vue immersif, scénarios alternatifs, caméra subjective.",
  },
  {
    id: "vlog",
    name: "AI Vlog & Characters",
    hintFr: "Personnages qui vloguent, parlent caméra et vivent une journée.",
    hintEn: "Characters vlogging, talking to camera, and living a day.",
    prompt:
      "Univers visuel : AI Vlog & Characters. Personnages qui vloguent, parlent caméra, journée vécue.",
  },
  {
    id: "explainer",
    name: "Educational & Explainer",
    hintFr: "Explications claires, visuels pédagogiques et narration simple.",
    hintEn: "Clear explanations, teaching visuals, and simple narration.",
    prompt:
      "Univers visuel : Educational & Explainer. Explications claires, visuels pédagogiques, narration simple.",
  },
];

export const SERIES_VIDEO_THEMES: ThemeOption[] = [...THEMES, ...FORMAT_THEMES];

export const THEME_IMAGES: Record<ThemeId, string> = {
  fruit: "/themes/fruit.jpg",
  anime: "/themes/anime.jpg",
  horror: "/themes/horror.jpg",
  clay: "/themes/clay.jpg",
  animals: "/themes/animals.jpg",
  realistic: "/themes/realistic.jpg",
  objects: "/themes/objects.jpg",
  "micro-drama": "/themes/micro-drama.jpg",
  pov: "/themes/pov.jpg",
  vlog: "/themes/vlog.jpg",
  explainer: "/themes/explainer.jpg",
};

export function themeById(id: string | null | undefined) {
  return SERIES_VIDEO_THEMES.find((item) => item.id === id) ?? THEMES[5];
}

export function readStoredTheme(): ThemeId {
  if (typeof window === "undefined") return "realistic";
  try {
    const raw = window.localStorage.getItem("zyliad-theme");
    return SERIES_VIDEO_THEMES.some((item) => item.id === raw) ? (raw as ThemeId) : "realistic";
  } catch {
    return "realistic";
  }
}

export function storeTheme(id: ThemeId) {
  try {
    window.localStorage.setItem("zyliad-theme", id);
  } catch {
    undefined;
  }
}

export function visiblePrompt(prompt: string) {
  return prompt.split("\nUnivers visuel :")[0]?.trim() || prompt;
}
