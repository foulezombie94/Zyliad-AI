import type { Metadata } from "next";
import { absoluteUrl, SITE_NAME } from "@/lib/site";
import type { Locale } from "@/lib/i18n";

export const HOME_META: Record<
  Locale,
  { title: string; description: string; ogLocale: string; path: string }
> = {
  fr: {
    title: "Créez des vidéos IA pour TikTok, Reels et Shorts | Zyliad",
    description:
      "Zyliad est un studio de création vidéo IA qui transforme une idée ou un prompt en vidéo complète : scénario, personnages, scènes, montage et sous-titres, réunis au même endroit.",
    ogLocale: "fr_FR",
    path: "/",
  },
  en: {
    title: "AI Video Generator for TikTok, Reels & Shorts | Zyliad",
    description:
      "Zyliad is an all-in-one AI video studio that turns text prompts into ready-to-publish short-form videos in minutes. Create scripts, AI images, characters, scenes and subtitles — all in one place.",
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
