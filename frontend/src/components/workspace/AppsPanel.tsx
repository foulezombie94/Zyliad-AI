"use client";

import Link from "next/link";
import { Clapperboard, Languages, Megaphone, Users } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";

const COPY = {
  fr: {
    kicker: "Zyliad",
    title: "Apps",
    subtitle: "Lancez un workflow de production : casting, storyboard, localisation ou campagne.",
    open: "Ouvrir",
    cards: [
      {
        id: "casting",
        href: "/studio/characters",
        title: "Casting",
        body: "Choisissez les personnages, les voix et la continuité avant de tourner.",
      },
      {
        id: "storyboards",
        href: "/studio/production",
        title: "Storyboards",
        body: "Passez du brief au plan de tournage, plan par plan.",
      },
      {
        id: "localization",
        href: "/studio/create",
        title: "Localisation",
        body: "Adaptez le film pour une autre langue, un autre marché ou un autre format.",
      },
      {
        id: "campaign",
        href: "/studio/create",
        title: "Campagne",
        body: "Déclinez un même récit en plusieurs cuts pour une campagne.",
      },
    ],
  },
  en: {
    kicker: "Zyliad",
    title: "Apps",
    subtitle: "Start a production workflow: casting, storyboards, localization, or campaign.",
    open: "Open",
    cards: [
      {
        id: "casting",
        href: "/studio/characters",
        title: "Casting",
        body: "Lock characters, voices, and continuity before you shoot.",
      },
      {
        id: "storyboards",
        href: "/studio/production",
        title: "Storyboards",
        body: "Move from brief to a shot-by-shot production plan.",
      },
      {
        id: "localization",
        href: "/studio/create",
        title: "Localization",
        body: "Adapt the film for another language, market, or format.",
      },
      {
        id: "campaign",
        href: "/studio/create",
        title: "Campaign",
        body: "Spin one story into multiple cuts for a campaign.",
      },
    ],
  },
} as const;

const ICONS = {
  casting: Users,
  storyboards: Clapperboard,
  localization: Languages,
  campaign: Megaphone,
} as const;

export function AppsPanel() {
  const { locale } = useLanguage();
  const copy = COPY[locale === "en" ? "en" : "fr"];

  return (
    <div className="min-h-full bg-[#141414] text-white">
      <div className="mx-auto w-full max-w-[1080px] px-5 py-8 sm:px-8">
        <p className="text-[11px] font-medium tracking-[0.16em] text-[#d1fe17] uppercase">{copy.kicker}</p>
        <h1 className="mt-2 text-[28px] leading-8 font-semibold tracking-[-0.03em]">{copy.title}</h1>
        <p className="mt-2 max-w-2xl text-[14px] leading-5 text-[#9a9a9a]">{copy.subtitle}</p>

        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          {copy.cards.map((card) => {
            const Icon = ICONS[card.id];
            return (
              <Link
                key={card.id}
                href={card.href}
                className="group rounded-2xl border border-white/[0.08] bg-[#1b1b1b] p-5 transition-colors hover:border-white/[0.16] hover:bg-[#202020] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d1fe17]"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-white/[0.06] text-[#d1fe17]">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <span className="text-[12px] text-[#8a8a8a] group-hover:text-white">{copy.open}</span>
                </div>
                <h2 className="mt-4 text-[16px] leading-6 font-medium">{card.title}</h2>
                <p className="mt-1.5 text-[13px] leading-5 text-[#9a9a9a]">{card.body}</p>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
