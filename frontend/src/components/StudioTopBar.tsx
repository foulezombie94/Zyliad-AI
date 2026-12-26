"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Coins, PanelLeft } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { categoryTitle, mainCategories } from "@/lib/categories";

export function StudioTopBar({ credits }: { credits?: number }) {
  const pathname = usePathname();
  const { locale, t } = useLanguage();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    function sync() {
      try {
        const raw =
          window.localStorage.getItem("zyliad-sidebar") ??
          window.localStorage.getItem("zyliad-notion-sidebar");
        setCollapsed(Boolean(raw && JSON.parse(raw).collapsed));
      } catch {
        setCollapsed(false);
      }
    }
    sync();
    window.addEventListener("zyliad-sidebar-change", sync);
    return () => window.removeEventListener("zyliad-sidebar-change", sync);
  }, []);
  const category = mainCategories.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  const title =
    pathname === "/studio"
      ? t.home
      : pathname.startsWith("/studio/credits")
        ? t.credits
        : pathname.startsWith("/studio/settings")
          ? t.settings
          : pathname.startsWith("/studio/projects/")
          ? t.film
          : pathname.startsWith("/studio/ask")
            ? t.askTitle
          : category
            ? categoryTitle(category, locale)
            : t.studio;

  return (
    <header className="flex h-11 shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#0f1113] px-4">
      <div className="flex min-w-0 items-center gap-2">
        <Link
          href="/studio"
          aria-label="Zyliad"
          className="grid size-6 shrink-0 place-items-center rounded-md bg-[#d1fe17] text-[11px] font-bold text-black lg:hidden"
        >
          Z
        </Link>
        {collapsed && (
          <button
            type="button"
            aria-label={t.openSidebar}
            onClick={() => window.dispatchEvent(new Event("zyliad-sidebar-toggle"))}
            className="hidden h-7 w-7 place-items-center rounded-md text-[#9b9b9b] hover:bg-white/[0.055] hover:text-white lg:grid"
          >
            <PanelLeft size={16} strokeWidth={2} />
          </button>
        )}
        <p className="truncate text-[13px] text-[#9b9b9b]">
          Studio / <span className="text-[#d4d4d4]">{title}</span>
        </p>
      </div>
      <Link
        href="/studio/credits"
        aria-label={`${credits ?? "—"} ${t.seriesCreditsUnit}`}
        title={locale === "fr" ? "Ouvrir les crédits" : "Open credits"}
        className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[12px] text-[#d4d4d4] hover:bg-white/[0.055]"
      >
        <Coins size={13} strokeWidth={2} className="text-[#d1fe17]" />
        {credits ?? "—"} {t.seriesCreditsUnit}
      </Link>
    </header>
  );
}
