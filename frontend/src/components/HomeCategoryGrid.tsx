"use client";

import Link from "next/link";
import { useLanguage } from "@/components/LanguageProvider";
import { PixelIcon, type PixelIconName } from "@/components/PixelIcon";
import { Badge } from "@/components/ui/badge";
import {
  categoryRole,
  categoryTitle,
  featuresFor,
  mainCategories,
} from "@/lib/categories";

const PIXEL_BY_SLUG: Record<string, PixelIconName> = {
  series: "series",
  video: "video",
  production: "production",
  edit: "edit",
  characters: "characters",
  content: "content",
};

export function HomeCategoryGrid() {
  const { locale, t } = useLanguage();

  return (
    <div className="grid grid-cols-1 gap-px border border-black/10 bg-black/10 sm:grid-cols-2 lg:grid-cols-3">
      {mainCategories.map((category, index) => (
        <Link
          key={category.slug}
          href="/signup"
          className="hf-motion group/cell block bg-white p-6 hover:bg-[#f4f4f5]"
        >
          <div className="flex items-start justify-between gap-3">
            <PixelIcon
              name={PIXEL_BY_SLUG[category.slug] ?? "star"}
              className="size-8 text-[#2563eb] transition-transform duration-200 ease-out group-hover/cell:-translate-y-1"
            />
            <span className="font-mono text-xs text-[#71717a]">
              {String(index + 1).padStart(2, "0")}
            </span>
          </div>
          <div className="mt-6 flex items-center gap-2">
            <h3 className="text-base font-semibold text-[#18181b]">
              {categoryTitle(category, locale)}
            </h3>
            {index === 0 && (
              <Badge variant="lime" className="rounded-none text-xs">
                {t.freeBadge}
              </Badge>
            )}
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[#71717a]">
            {categoryRole(category, locale)}
          </p>
          {featuresFor(category.slug).length > 0 && (
            <p className="mt-3 text-xs text-[#2563eb]">
              {featuresFor(category.slug)
                .map((item) => categoryTitle(item, locale))
                .join(" · ")}
            </p>
          )}
        </Link>
      ))}
    </div>
  );
}