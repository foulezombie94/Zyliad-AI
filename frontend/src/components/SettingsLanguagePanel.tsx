"use client";

import { Check } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const options: { id: Locale; native: string }[] = [
  { id: "fr", native: "Français" },
  { id: "en", native: "English" },
];

export function SettingsLanguagePanel({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale, t } = useLanguage();

  return (
    <div className={compact ? "px-5 py-5" : "mx-auto max-w-2xl px-4 py-8 md:px-8"}>
      <p className="text-[11px] font-medium tracking-[0.16em] text-[#6b6c66] uppercase">
        {t.settings}
      </p>
      <h1 className="mt-2 text-2xl font-semibold text-[#1c1c19]">
        {t.settingsLanguageTitle}
      </h1>
      <p className="mt-2 max-w-xl text-sm leading-6 text-[#6b6c66]">
        {t.settingsLanguageBody}
      </p>

      <div className="mt-6 grid gap-2">
        {options.map((option) => {
          const selected = locale === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setLocale(option.id)}
              className={cn(
                "flex h-14 items-center justify-between rounded-xl px-4 text-left",
                selected
                  ? "bg-[#1c1c19]/[0.08] text-[#1c1c19] ring-1 ring-[#1c1c19]/35"
                  : "bg-[#1c1c19]/[0.03] text-[#3f403b] ring-1 ring-[#1c1c19]/[0.06] hover:bg-[#1c1c19]/[0.06]",
              )}
            >
              <span>
                <span className="block text-[15px] font-medium">{option.native}</span>
                <span className="block font-mono text-[11px] text-[#6b6c66]">
                  {option.id.toUpperCase()}
                </span>
              </span>
              {selected && (
                <Check size={16} strokeWidth={2} className="text-[#55750a]" />
              )}
            </button>
          );
        })}
      </div>

      <p className="mt-4 text-[12px] text-[#6b6c66]">{t.settingsSaved}</p>
    </div>
  );
}
