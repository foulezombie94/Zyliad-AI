import type { Locale } from "@/lib/i18n";

export const mainCategories = [
  {
    slug: "series",
    href: "/studio/series",
    title: "Series",
    titleFr: "Séries",
    navLabel: "Séries",
    navLabelEn: "Series",
    shortNav: "Séries",
    shortNavEn: "Series",
    short: "Series",
    role: "Créer une série, ses personnages et ses épisodes.",
    roleEn: "Create a series, its characters, and its episodes.",
    image: "/categories/series.jpg",
  },
  {
    slug: "video",
    href: "/studio/video",
    title: "Video Creation",
    titleFr: "Création vidéo",
    navLabel: "Création vidéo",
    navLabelEn: "Video Creation",
    short: "Video",
    shortNav: "Vidéo",
    shortNavEn: "Video",
    role: "Générer les vidéos avec des modèles IA.",
    roleEn: "Generate videos with AI models.",
    image: "/categories/video.jpg",
  },
  {
    slug: "production",
    href: "/studio/production",
    title: "Production Studio",
    titleFr: "Production Studio",
    navLabel: "Production Studio",
    navLabelEn: "Production Studio",
    short: "Production",
    shortNav: "Production",
    shortNavEn: "Production",
    role: "Transformer une idée en production vidéo complète.",
    roleEn: "Turn an idea into a full video production.",
    image: "/categories/production.jpg",
  },
  {
    slug: "edit",
    href: "/studio/edit",
    title: "Video Editor",
    titleFr: "Éditeur vidéo",
    navLabel: "Éditeur vidéo",
    navLabelEn: "Video Editor",
    short: "Edit",
    shortNav: "Montage",
    shortNavEn: "Edit",
    role: "Monter les plans, ajouter audio, musique et sous-titres.",
    roleEn: "Edit shots, then add audio, music, and subtitles.",
    image: "/categories/edit.jpg",
  },
  {
    slug: "characters",
    href: "/studio/characters",
    title: "Character Studio",
    titleFr: "Character Studio",
    navLabel: "Character Studio",
    navLabelEn: "Character Studio",
    short: "Characters",
    shortNav: "Casting",
    shortNavEn: "Cast",
    role: "Créer et maintenir des personnages cohérents.",
    roleEn: "Create and keep consistent characters.",
    image: "/categories/characters.jpg",
  },
  {
    slug: "content",
    href: "/studio/content",
    title: "Content Library",
    titleFr: "Bibliothèque de contenu",
    navLabel: "Bibliothèque de contenu",
    navLabelEn: "Content Library",
    short: "Content",
    shortNav: "Contenu",
    shortNavEn: "Content",
    role: "Produire du contenu destiné aux créateurs et réseaux sociaux.",
    roleEn: "Produce content for creators and social networks.",
    image: "/categories/content.jpg",
  },
] as const;

export const supportingElements = [
  {
    slug: "text-to-video",
    parent: "video",
    href: "/studio/video",
    title: "Text-to-Video",
    titleFr: "Texte vers vidéo",
    nature: "Une méthode de génération vidéo.",
    natureEn: "A video generation method.",
  },
  {
    slug: "models",
    parent: "video",
    href: "/studio/video",
    title: "Multi-Model AI Platform",
    titleFr: "Plateforme multi-modèles",
    nature: "Une architecture donnant accès à plusieurs modèles.",
    natureEn: "An architecture that gives access to several models.",
  },
  {
    slug: "social",
    parent: "content",
    href: "/studio/content",
    title: "AI Social Media Content",
    titleFr: "Contenu réseaux sociaux",
    nature: "Un usage ciblé de l'application.",
    natureEn: "A targeted use of the app.",
  },
  {
    slug: "creative",
    parent: "studio",
    href: "/studio",
    title: "AI Creative Studio",
    titleFr: "Studio créatif",
    nature: "Le positionnement global de l'interface et de l'expérience produit.",
    natureEn: "The overall positioning of the interface and product experience.",
  },
] as const;

export function featuresFor(parent: string) {
  return supportingElements.filter((item) => item.parent === parent);
}

export function categoryNavLabel(
  item: (typeof mainCategories)[number],
  locale: Locale,
) {
  return locale === "en" ? item.navLabelEn : item.navLabel;
}

export function categoryTitle(
  item: { title: string; titleFr: string },
  locale: Locale,
) {
  return locale === "en" ? item.title : item.titleFr;
}

export function categoryRole(
  item: { role: string; roleEn: string },
  locale: Locale,
) {
  return locale === "en" ? item.roleEn : item.role;
}

export function supportingNature(
  item: { nature: string; natureEn: string },
  locale: Locale,
) {
  return locale === "en" ? item.natureEn : item.nature;
}
