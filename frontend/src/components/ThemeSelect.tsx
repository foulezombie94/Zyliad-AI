"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { THEMES, type ThemeId } from "@/lib/themes";
import { cn } from "@/lib/utils";

export function ThemeSelect({
  value,
  onChange,
}: {
  value: ThemeId;
  onChange: (id: ThemeId) => void;
}) {
  const { locale, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const selected = THEMES.find((item) => item.id === value) ?? THEMES[5];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t.themeLabel}
          className="h-8 min-w-0 max-w-[116px] shrink truncate rounded-full bg-[#1c1c19]/[0.045] px-2.5 text-xs text-[#1c1c19] ring-1 ring-[#1c1c19]/[0.08] transition-colors hover:bg-[#1c1c19]/[0.08] hover:text-[#1c1c19] sm:max-w-[148px] sm:px-3"
        >
          {selected.name}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        sideOffset={8}
        collisionPadding={12}
        className="max-h-[min(70vh,380px)] w-[min(216px,calc(100vw-1.5rem))] gap-0.5 overflow-y-auto overscroll-contain rounded-2xl border-[#1c1c19]/[0.12] bg-[#141619]/98 p-1.5 text-[#3f403b] shadow-[0_20px_50px_rgba(0,0,0,0.65)] backdrop-blur-xl supports-[height:100dvh]:max-h-[min(70dvh,380px)] sm:max-h-[min(72dvh,460px)] sm:w-72 sm:gap-1"
      >
        <p className="border-b border-[#1c1c19]/[0.06] px-2 pb-1.5 pt-1 text-[10px] font-medium uppercase tracking-wide text-[#6b6c66] sm:border-0 sm:py-1.5 sm:text-[11px] sm:font-normal sm:normal-case sm:tracking-normal sm:text-[#6b6c66]">
          {t.themeLabel}
        </p>
        <div className="grid gap-0.5 pt-0.5 sm:pt-0">
          {THEMES.map((theme) => (
            <button
              key={theme.id}
              type="button"
              onClick={() => {
                onChange(theme.id);
                setOpen(false);
              }}
              className={cn(
                "flex items-center gap-2 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-[#1c1c19]/[0.05] sm:items-start sm:py-2",
                selected.id === theme.id && "bg-[#eaf3c4] text-[#55750a] sm:bg-[#1c1c19]/[0.06] sm:text-[#1c1c19]",
              )}
            >
              <span className="grid size-3.5 shrink-0 place-items-center text-[#55750a] sm:mt-0.5 sm:size-4">
                {selected.id === theme.id ? <Check size={12} /> : null}
              </span>
              <span className="min-w-0">
                <span
                  className={cn(
                    "block truncate text-xs sm:text-sm",
                    selected.id === theme.id ? "font-medium text-[#55750a] sm:text-[#1c1c19]" : "text-[#1c1c19]",
                  )}
                >
                  {theme.name}
                </span>
                <span className="hidden text-[11px] leading-4 text-[#6b6c66] sm:mt-0.5 sm:block">
                  {locale === "en" ? theme.hintEn : theme.hintFr}
                </span>
              </span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
