import type { Metadata } from "next";
import { absoluteUrl, SITE_NAME } from "@/lib/site";
import type { Locale } from "@/lib/i18n";

export const HOME_META: Record<
  Locale,
  { title: string; description: string; ogLocale: string; path: string }
> = {
  fr: {
    title: "Générateur de vidéos IA pour TikTok, Reels et Shorts | Zyliad",
    description:
      "Zyliad est un studio IA qui transforme un prompt en vidéo finie en 5 minutes : scripts, images, personnages, montage et sous-titres.",
    ogLocale: "fr_FR",
    path: "/",
  },
  en: {
    title: "AI Video Generator for TikTok, Reels & Shorts | Zyliad",
    description:
      "Zyliad is an AI studio that turns one prompt into a finished video in 5 minutes: scripts, images, characters, editing, and captions.",
    ogLocale: "en_US",
    path: "/en",
  },
};

export function homeMetadata(locale: Locale): Metadata {
  const meta = HOME_META[locale];
  return {
    title: { absolute: meta.title },
    description: meta.description,
    alternates: {
      canonical: meta.path,
      languages: {
        fr: "/",
        en: "/en",
        "x-default": "/",
      },
    },
    openGraph: {
      type: "website",
      locale: meta.ogLocale,
      siteName: SITE_NAME,
      title: meta.title,
      description: meta.description,
      url: absoluteUrl(meta.path),
      images: [
        {
          url: absoluteUrl("/zyliad-video/screenshots/01-landing.png"),
          width: 3840,
          height: 2160,
          alt: meta.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: meta.title,
      description: meta.description,
      images: [absoluteUrl("/zyliad-video/screenshots/01-landing.png")],
    },
  };
}
