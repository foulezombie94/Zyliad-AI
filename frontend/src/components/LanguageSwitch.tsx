"use client";

import { useLanguage } from "@/components/LanguageProvider";
import { cn } from "@/lib/utils";

export function LanguageSwitch({ className }: { className?: string }) {
  const { locale, setLocale, t } = useLanguage();

  return (
    <div
      className={cn(
        "inline-flex items-center rounded-lg border border-white/10 bg-white/[0.03] p-0.5",
        className,
      )}
      role="group"
      aria-label={t.language}
    >
      {(["fr", "en"] as const).map((id) => (
        <button
          key={id}
          type="button"
          onClick={() => setLocale(id)}
          className={cn(
            "h-7 min-w-8 rounded-md px-2 font-mono text-[11px] uppercase",
            locale === id
              ? "bg-[#d1fe17] font-semibold text-[#1a1a1a]"
              : "text-[#9b9b9b] hover:text-white",
          )}
        >
          {id}
        </button>
      ))}
    </div>
  );
}
