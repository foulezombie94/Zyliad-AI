"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Coins, Languages, UserRound } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { StudioGlyph } from "@/components/StudioGlyph";
import { cn } from "@/lib/utils";

export function SettingsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { t } = useLanguage();

  const items = [
    {
      href: "/studio/settings/language",
      label: t.settingsLanguage,
      icon: Languages,
      tone: "lime" as const,
    },
    {
      href: "/studio/settings/account",
      label: t.settingsAccount,
      icon: UserRound,
      tone: "sky" as const,
    },
    {
      href: "/studio/settings/credits",
      label: t.settingsCredits,
      icon: Coins,
      tone: "gold" as const,
    },
  ];

  return (
    <div className="flex min-h-full flex-col lg:flex-row">
      <aside className="shrink-0 border-b border-white/[0.06] bg-[#191919] lg:w-[240px] lg:border-r lg:border-b-0">
        <div className="px-4 pt-5 pb-3">
          <p className="text-[11px] font-medium tracking-[0.16em] text-[#6f6f6f] uppercase">
            {t.settings}
          </p>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible">
          {items.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex h-9 shrink-0 items-center gap-2 rounded-md px-2 text-[14px]",
                  active
                    ? "bg-white/[0.08] font-medium text-white"
                    : "text-[#d4d4d4] hover:bg-white/[0.055]",
                )}
              >
                <StudioGlyph icon={item.icon} tone={item.tone} active={active} size="sm" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
