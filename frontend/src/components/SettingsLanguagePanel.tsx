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
      <p className="text-[11px] font-medium tracking-[0.16em] text-[#6f6f6f] uppercase">
        {t.settings}
      </p>
      <h1 className="mt-2 text-2xl font-semibold text-white">
        {t.settingsLanguageTitle}
      </h1>
      <p className="mt-2 max-w-xl text-sm leading-6 text-[#8a8a8a]">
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
                  ? "bg-white/[0.08] text-white ring-1 ring-[#d1fe17]/50"
                  : "bg-white/[0.03] text-[#d4d4d4] ring-1 ring-white/[0.06] hover:bg-white/[0.06]",
              )}
            >
              <span>
                <span className="block text-[15px] font-medium">{option.native}</span>
                <span className="block font-mono text-[11px] text-[#8a8a8a]">
                  {option.id.toUpperCase()}
                </span>
              </span>
              {selected && (
                <Check size={16} strokeWidth={2} className="text-[#d1fe17]" />
              )}
            </button>
          );
        })}
      </div>

      <p className="mt-4 text-[12px] text-[#6f6f6f]">{t.settingsSaved}</p>
    </div>
  );
}
