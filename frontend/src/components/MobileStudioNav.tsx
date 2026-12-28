"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Coins,
  Film,
  House,
  LayoutGrid,
  Library,
  Settings2,
  Sparkles,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { StudioGlyph } from "@/components/StudioGlyph";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { categoryNavLabel, mainCategories } from "@/lib/categories";
import { categoryIcons, categoryTones, type CategorySlug } from "@/lib/studio-icons";
import { cn } from "@/lib/utils";

export function MobileStudioNav({ credits }: { credits?: number }) {
  const pathname = usePathname();
  const { locale, t } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);

  const isHome = pathname === "/studio";
  const isSeries = pathname.startsWith("/studio/series");
  const isVideo = pathname.startsWith("/studio/video");
  const isAsk = pathname.startsWith("/studio/ask");
  const isMoreActive = !isHome && !isSeries && !isVideo && !isAsk;

  const primaryItems = [
    {
      href: "/studio",
      label: t.home,
      icon: House,
      active: isHome,
    },
    {
      href: "/studio/series",
      label: locale === "en" ? "Series" : "Séries",
      icon: Library,
      active: isSeries,
    },
    {
      href: "/studio/video",
      label: locale === "en" ? "Video" : "Vidéo",
      icon: Film,
      active: isVideo,
    },
    {
      href: "/studio/ask",
      label: "Ask AI",
      icon: Sparkles,
      active: isAsk,
    },
  ];

  return (
    <div className="lg:hidden">
      <nav
        aria-label={locale === "en" ? "Mobile navigation" : "Navigation mobile"}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.08] bg-[#111316]/95 pt-1.5 pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl [@media(max-height:460px)]:pt-1 [@media(max-height:460px)]:pb-[max(0.25rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-5 items-center gap-1">
          {primaryItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[10px] font-medium transition-colors [@media(max-height:460px)]:flex-row [@media(max-height:460px)]:gap-1.5 [@media(max-height:460px)]:py-1.5",
                  item.active
                    ? "bg-[#d1fe17]/10 text-[#d1fe17]"
                    : "text-[#8e9094] active:bg-white/[0.06] active:text-white",
                )}
              >
                <Icon size={18} strokeWidth={item.active ? 2.2 : 1.8} className="[@media(max-height:460px)]:size-4" />
                <span className="truncate leading-none">{item.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className={cn(
              "flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[10px] font-medium transition-colors [@media(max-height:460px)]:flex-row [@media(max-height:460px)]:gap-1.5 [@media(max-height:460px)]:py-1.5",
              menuOpen || isMoreActive
                ? "bg-[#d1fe17]/10 text-[#d1fe17]"
                : "text-[#8e9094] active:bg-white/[0.06] active:text-white",
            )}
          >
            <LayoutGrid size={18} strokeWidth={menuOpen || isMoreActive ? 2.2 : 1.8} className="[@media(max-height:460px)]:size-4" />
            <span className="truncate leading-none">
              {locale === "en" ? "More" : "Menu"}
            </span>
          </button>
        </div>
      </nav>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent
          side="bottom"
          showCloseButton={true}
          className="rounded-t-2xl border-t border-white/[0.08] bg-[#141618] px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-white"
        >
          <div className="mx-auto mb-1 h-1 w-10 rounded-full bg-white/15" />
          <SheetHeader className="p-0 text-left">
            <SheetTitle className="text-base font-semibold text-white">
              {t.categories}
            </SheetTitle>
            <SheetDescription className="text-xs text-[#828282]">
              {locale === "en"
                ? "All Zyliad AI studio tools"
                : "Tous les outils du studio Zyliad AI"}
            </SheetDescription>
          </SheetHeader>

          <div className="grid grid-cols-2 gap-2">
            {mainCategories.map((item) => {
              const Icon = categoryIcons[item.slug as CategorySlug];
              const tone = categoryTones[item.slug as CategorySlug];
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.slug}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl bg-[#101114] px-3 py-2.5 text-left ring-1 transition-colors last:odd:col-span-2",
                    active
                      ? "bg-[#1a1d14] ring-[#d1fe17]/60"
                      : "ring-white/[0.07] active:bg-white/[0.06]",
                  )}
                >
                  <StudioGlyph icon={Icon} tone={tone} size="sm" />
                  <span className="truncate text-xs font-medium text-white">
                    {categoryNavLabel(item, locale)}
                  </span>
                </Link>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2 border-t border-white/[0.06] pt-3">
            <Link
              href="/studio/credits"
              onClick={() => setMenuOpen(false)}
              className="flex items-center justify-between gap-2 rounded-xl bg-[#101114] px-3 py-2.5 ring-1 ring-white/[0.07]"
            >
              <span className="inline-flex items-center gap-2 text-xs font-medium text-white">
                <Coins size={15} className="text-[#d1fe17]" />
                {t.credits}
              </span>
              {credits !== undefined ? (
                <span className="font-mono text-xs tabular-nums text-[#d1fe17]">{credits}</span>
              ) : (
                <span
                  aria-hidden="true"
                  className="h-2.5 w-7 animate-pulse rounded-full bg-[#d1fe17]/25 motion-reduce:animate-none"
                />
              )}
            </Link>
            <Link
              href="/studio/settings"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2 rounded-xl bg-[#101114] px-3 py-2.5 text-xs font-medium text-white ring-1 ring-white/[0.07]"
            >
              <Settings2 size={15} className="text-[#9b9b9b]" />
              {t.settings}
            </Link>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
