"use client";

import Image from "next/image";
import { useLanguage } from "@/components/LanguageProvider";
import { THEME_IMAGES, THEMES, type ThemeId, type ThemeOption } from "@/lib/themes";
import { cn } from "@/lib/utils";

export function ThemePicker({
  value,
  onChange,
  themes = THEMES,
}: {
  value: ThemeId;
  onChange: (id: ThemeId) => void;
  themes?: ThemeOption[];
}) {
  const { locale, t } = useLanguage();

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium text-[#1c1c19]">{t.themeLabel}</p>
      <p className="text-xs leading-5 text-[#6b6c66]">{t.themeHint}</p>
      <div className={cn("grid gap-1.5 sm:gap-1", themes.length > 6 ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-2 sm:grid-cols-4")}>
        {themes.map((theme) => (
          <button
            key={theme.id}
            type="button"
            title={locale === "en" ? theme.hintEn : theme.hintFr}
            onClick={() => onChange(theme.id)}
            className={cn(
              "overflow-hidden rounded-md text-left ring-1",
              value === theme.id ? "ring-[#1c1c19]" : "ring-[#1c1c19]/[0.08]",
            )}
          >
            <div className="relative aspect-[4/3]">
              <Image
                src={THEME_IMAGES[theme.id]}
                alt=""
                fill
                quality={75}
                className="object-cover"
                sizes="(max-width: 640px) 30vw, 120px"
              />
            </div>
            <p className="truncate bg-[#ffffff] px-1.5 py-1 text-[11px] font-medium text-[#1c1c19] sm:px-1 sm:py-0.5 sm:text-[10px]">{theme.name}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
