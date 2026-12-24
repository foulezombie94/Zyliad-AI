"use client";

import Image from "next/image";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { StudioGlyph } from "@/components/StudioGlyph";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  categoryRole,
  categoryTitle,
  featuresFor,
  mainCategories,
} from "@/lib/categories";
import { categoryIconList, categoryTones, type CategorySlug } from "@/lib/studio-icons";

export function HomeCategoryGrid() {
  const { locale, t } = useLanguage();

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {mainCategories.map((category, index) => {
        const Icon = categoryIconList[index] ?? Sparkles;
        return (
          <Link key={category.slug} href="/signup">
            <Card className="h-full overflow-hidden rounded-2xl border-0 bg-[#1c1e21] py-0 ring-white/[0.06] transition-colors hover:bg-[#23262a] hover:ring-white/20">
              <div className="relative aspect-[16/9]">
                <Image
                  src={category.image}
                  alt=""
                  fill
                  quality={85}
                  preload={index === 0}
                  className="object-cover"
                  sizes="(max-width: 768px) 100vw, 50vw"
                />
              </div>
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <StudioGlyph
                    icon={Icon}
                    tone={categoryTones[category.slug as CategorySlug]}
                    size="lg"
                  />
                  {index === 0 && (
                    <Badge variant="lime" className="rounded text-[10px]">
                      {t.freeBadge}
                    </Badge>
                  )}
                </div>
                <CardTitle className="text-white">{categoryTitle(category, locale)}</CardTitle>
                <CardDescription>{categoryRole(category, locale)}</CardDescription>
                {featuresFor(category.slug).length > 0 && (
                  <p className="mt-1 text-[11px] text-[#d1fe17]">
                    {featuresFor(category.slug)
                      .map((item) => categoryTitle(item, locale))
                      .join(" · ")}
                  </p>
                )}
              </CardHeader>
            </Card>
          </Link>
        );
      })}
    </div>
  );
}
