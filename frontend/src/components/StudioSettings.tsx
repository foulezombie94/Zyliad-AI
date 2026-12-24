"use client";

import { useEffect, useState } from "react";
import { Coins, Languages, UserRound } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { CreditsPanel } from "@/components/CreditsPanel";
import { useLanguage } from "@/components/LanguageProvider";
import { SettingsAccountPanel } from "@/components/SettingsAccountPanel";
import { SettingsLanguagePanel } from "@/components/SettingsLanguagePanel";
import { StudioGlyph } from "@/components/StudioGlyph";
import { cn } from "@/lib/utils";

export type SettingsSection = "language" | "account" | "credits";

export function StudioSettings({
  open,
  onOpenChange,
  initialSection = "language",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialSection?: SettingsSection;
}) {
  const { t } = useLanguage();
  const [section, setSection] = useState<SettingsSection>(initialSection);

  useEffect(() => {
    if (open) setSection(initialSection);
  }, [initialSection, open]);

  const items = [
    {
      id: "language" as const,
      label: t.settingsLanguage,
      icon: Languages,
      tone: "lime" as const,
    },
    {
      id: "account" as const,
      label: t.settingsAccount,
      icon: UserRound,
      tone: "sky" as const,
    },
    {
      id: "credits" as const,
      label: t.settingsCredits,
      icon: Coins,
      tone: "gold" as const,
    },
  ];

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setSection("language");
      }}
    >
      <DialogContent
        overlayClassName="bg-black/70 supports-backdrop-filter:backdrop-blur-md"
        className="flex max-h-[calc(100vh-1.5rem)] w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden rounded-2xl border-0 bg-[#161616] p-0 text-white shadow-[0_24px_80px_rgba(0,0,0,0.55)] ring-1 ring-white/10 supports-[height:100dvh]:max-h-[calc(100dvh-1.5rem)] sm:max-w-[920px]"
      >
        <DialogTitle className="sr-only">{t.settings}</DialogTitle>
        <DialogDescription className="sr-only">
          {t.settingsLanguageBody}
        </DialogDescription>

        <div className="flex h-[min(640px,82vh)] min-h-0 flex-1 flex-col overflow-hidden supports-[height:100dvh]:h-[min(640px,82dvh)] md:flex-row">
          <aside className="shrink-0 border-b border-white/[0.06] bg-[#191919] md:w-[210px] md:border-r md:border-b-0">
            <div className="px-4 pt-4 pb-2.5 md:pb-3">
              <p className="text-[11px] font-medium tracking-[0.16em] text-[#6f6f6f] uppercase">
                {t.settings}
              </p>
            </div>
            <nav className="flex gap-1 overflow-x-auto px-3 pb-3 pr-12 md:flex-col md:overflow-visible md:pr-3">
              {items.map((item) => {
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    className={cn(
                      "flex h-9 shrink-0 items-center gap-2 rounded-md px-2.5 text-left text-[13px] transition-colors md:px-2 md:text-[14px]",
                      active
                        ? "bg-white/[0.08] font-medium text-white"
                        : "text-[#d4d4d4] hover:bg-white/[0.055]",
                    )}
                  >
                    <StudioGlyph icon={item.icon} tone={item.tone} active={active} size="sm" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
            {section === "language" && <SettingsLanguagePanel compact />}
            {section === "account" && <SettingsAccountPanel compact />}
            {section === "credits" && <CreditsPanel compact />}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
