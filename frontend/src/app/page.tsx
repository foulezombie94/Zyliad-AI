"use client";

import Link from "next/link";
import { HomeCategoryGrid } from "@/components/HomeCategoryGrid";
import { useLanguage } from "@/components/LanguageProvider";
import { PublicShell } from "@/components/PublicShell";
import { MediaVisual } from "@/components/MediaVisual";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { categoryTitle, mainCategories } from "@/lib/categories";

export default function Home() {
  const { locale, t } = useLanguage();
  const heroCards = mainCategories.slice(0, 4).map((category) => ({
    title: categoryTitle(category, locale),
    text: locale === "en" ? category.roleEn : category.role,
  }));

  return (
    <PublicShell>
      <main className="px-4 py-5 md:px-6">
        <section className="flex gap-3 overflow-x-auto pb-2">
          {heroCards.map((card, index) => (
            <article key={card.title} className="w-[280px] shrink-0 md:w-[340px]">
              <MediaVisual
                title={card.title}
                index={index}
                className="aspect-[16/10] rounded-2xl"
              />
              <h2 className="mt-3 text-[15px] font-semibold text-white">{card.title}</h2>
              <p className="mt-1 line-clamp-1 text-[13px] text-[#828282]">{card.text}</p>
            </article>
          ))}
        </section>

        <section className="mt-8 grid gap-3 lg:grid-cols-[1.15fr_1fr]">
          <Card className="relative min-h-[280px] overflow-hidden rounded-2xl border-0 bg-[#1c1e21] py-0 ring-white/[0.06]">
            <MediaVisual title="" index={2} className="absolute inset-0" />
            <CardContent className="relative z-10 flex h-full min-h-[280px] flex-col justify-end p-6">
              <Badge variant="lime" className="w-fit rounded">
                {t.newBadge}
              </Badge>
              <h2 className="hf-display mt-3 max-w-md text-3xl uppercase leading-none text-white md:text-4xl">
                {t.homeHero}
              </h2>
              <p className="mt-3 max-w-md text-sm text-white/70">{t.homeLead}</p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Button asChild variant="brand" className="h-11 rounded-xl px-4">
                  <Link href="/signup">{t.openStudio}</Link>
                </Button>
                <Button asChild variant="secondary" className="h-11 rounded-xl px-4">
                  <Link href="/login">{t.login}</Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          <HomeCategoryGrid />
        </section>

        <section className="mt-10 rounded-3xl bg-[#080809] px-6 py-14 text-center">
          <p className="text-xs uppercase tracking-[0.28em] text-[#d1fe17]">{t.studioHomeEyebrow}</p>
          <h2 className="hf-display mx-auto mt-4 max-w-3xl text-4xl uppercase leading-none text-white md:text-6xl">
            {t.homeCta}
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-sm text-[#828282]">{t.homeCtaLead}</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Button asChild variant="brand" className="h-11 rounded-xl px-5">
              <Link href="/signup">{t.getStarted}</Link>
            </Button>
            <Button asChild variant="secondary" className="h-11 rounded-xl px-5">
              <Link href="/login">{t.explore}</Link>
            </Button>
          </div>
        </section>
      </main>
    </PublicShell>
  );
}
