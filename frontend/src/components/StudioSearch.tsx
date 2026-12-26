"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import type { LucideIcon } from "lucide-react";
import {
  ArrowDown,
  ArrowUp,
  Coins,
  CornerDownLeft,
  FilePlay,
  House,
  Search,
  Settings2,
  Sparkles,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLanguage } from "@/components/LanguageProvider";
import { StudioGlyph } from "@/components/StudioGlyph";
import {
  categoryRole,
  categoryTitle,
  mainCategories,
  supportingElements,
  supportingNature,
} from "@/lib/categories";
import {
  categoryIcons,
  categoryTones,
  type CategorySlug,
  type IconTone,
} from "@/lib/studio-icons";
import { visiblePrompt } from "@/lib/themes";
import type { Project } from "@/lib/types";
import { cn } from "@/lib/utils";

type SearchItem = {
  href: string;
  title: string;
  hint: string;
  group: string;
  icon: LucideIcon;
  tone: IconTone | "neutral";
};

export function StudioSearch({
  open,
  onOpenChange,
  projects,
  onNavigate,
  onOpenSettings,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projects: Project[];
  onNavigate: (href: string) => void;
  onOpenSettings?: () => void;
}) {
  const { locale, t } = useLanguage();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const items = useMemo<SearchItem[]>(() => {
    const pages: SearchItem[] = [
      {
        href: "/studio",
        title: t.home,
        hint: t.homeOverview,
        group: t.navigation,
        icon: House,
        tone: "neutral",
      },
      {
        href: "/studio/credits",
        title: t.credits,
        hint: t.creditsHint,
        group: t.navigation,
        icon: Coins,
        tone: "lime",
      },
      {
        href: "/studio/ask",
        title: t.askTitle,
        hint: t.askLead,
        group: t.navigation,
        icon: Sparkles,
        tone: "lime",
      },
      {
        href: "/studio/settings/language",
        title: t.settings,
        hint: t.settingsLanguageBody,
        group: t.navigation,
        icon: Settings2,
        tone: "neutral",
      },
      ...mainCategories.map((item) => ({
        href: item.href,
        title: categoryTitle(item, locale),
        hint: categoryRole(item, locale),
        group: t.studio,
        icon: categoryIcons[item.slug as CategorySlug],
        tone: categoryTones[item.slug as CategorySlug],
      })),
      ...supportingElements.map((item) => ({
        href: item.href,
        title: categoryTitle(item, locale),
        hint: supportingNature(item, locale),
        group: t.studio,
        icon: item.parent === "video"
          ? categoryIcons.video
          : item.parent === "content"
            ? categoryIcons.content
            : House,
        tone: "neutral" as const,
      })),
      ...projects.map((project) => ({
        href: `/studio/projects/${project.id}`,
        title: project.title,
        hint: visiblePrompt(project.prompt),
        group: t.films,
        icon: FilePlay,
        tone: "sky" as const,
      })),
    ];
    const q = query.trim().toLowerCase();
    if (!q) return pages;
    return pages.filter(
      (item) =>
        item.title.toLowerCase().includes(q) || item.hint.toLowerCase().includes(q),
    );
  }, [locale, projects, query, t]);

  const groups = useMemo(() => {
    const order = [t.navigation, t.studio, t.films];
    let cursor = 0;
    return order
      .map((group) => ({
        group,
        items: items
          .filter((item) => item.group === group)
          .map((item) => ({ ...item, index: cursor++ })),
      }))
      .filter((entry) => entry.items.length > 0);
  }, [items, t.films, t.navigation, t.studio]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setActive(0);
      return;
    }
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  useEffect(() => {
    const node = listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    node?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function go(href: string) {
    onOpenChange(false);
    if (href.startsWith("/studio/settings")) {
      onOpenSettings?.();
      return;
    }
    onNavigate(href);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((value) => Math.min(items.length - 1, value + 1));
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((value) => Math.max(0, value - 1));
    }
    if (event.key === "Enter" && items[active]) {
      event.preventDefault();
      go(items[active].href);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        overlayClassName="bg-black/70 supports-backdrop-filter:backdrop-blur-md"
        className="gap-0 overflow-hidden rounded-2xl border-0 bg-[#ffffff] p-0 text-[#1c1c19] shadow-[0_24px_80px_rgba(28,28,25,0.18)] ring-1 ring-[#1c1c19]/10 sm:max-w-[560px]"
      >
        <DialogTitle className="sr-only">{t.searchTitle}</DialogTitle>
        <DialogDescription className="sr-only">
          {t.searchHint}
        </DialogDescription>

        <div className="flex items-center gap-3 border-b border-[#1c1c19]/[0.06] px-4 py-3">
          <Search size={16} strokeWidth={1.9} className="shrink-0 text-[#55750a]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={t.searchPlaceholder}
            className="h-9 min-w-0 flex-1 bg-transparent text-[15px] text-[#1c1c19] outline-none placeholder:text-[#6b6c66]"
          />
          <Kbd className="hidden sm:inline-flex">Esc</Kbd>
        </div>

        <div ref={listRef} className="studio-scroll-hidden max-h-[min(420px,58vh)] overflow-y-auto px-2 py-2">
          {items.length === 0 ? (
            <div className="px-3 py-10 text-center">
              <p className="text-sm text-[#1c1c19]">
                {t.searchEmpty} « {query.trim()} »
              </p>
              <p className="mt-1 text-xs text-[#6b6c66]">
                {t.searchEmptyHint}
              </p>
            </div>
          ) : (
            groups.map((entry) => (
              <div key={entry.group} className="mb-2 last:mb-0">
                <p className="px-2 py-1.5 text-[11px] font-medium tracking-[0.14em] text-[#6b6c66] uppercase">
                  {entry.group}
                </p>
                {entry.items.map((item) => {
                  const selected = item.index === active;
                  return (
                    <button
                      key={item.href + item.title}
                      type="button"
                      data-index={item.index}
                      onMouseEnter={() => setActive(item.index)}
                      onClick={() => go(item.href)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left",
                        selected ? "bg-[#1c1c19]/[0.08]" : "hover:bg-[#1c1c19]/[0.04]",
                      )}
                    >
                      <StudioGlyph icon={item.icon} tone={item.tone} active={selected} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] text-[#1c1c19]">{item.title}</span>
                        <span className="block truncate text-[12px] text-[#6b6c66]">{item.hint}</span>
                      </span>
                      {selected && (
                        <CornerDownLeft size={13} strokeWidth={1.9} className="shrink-0 text-[#55750a]" />
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#1c1c19]/[0.06] px-4 py-2.5 text-[11px] text-[#6b6c66]">
          <span className="inline-flex items-center gap-1.5">
            <Kbd>
              <ArrowUp size={11} strokeWidth={2} />
            </Kbd>
            <Kbd>
              <ArrowDown size={11} strokeWidth={2} />
            </Kbd>
            {t.navigate}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Kbd>
              <CornerDownLeft size={11} strokeWidth={2} />
            </Kbd>
            {t.open.toLowerCase()}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Kbd>Esc</Kbd>
            {t.close}
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Kbd({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-[#1c1c19]/10 bg-[#1c1c19]/[0.05] px-1 font-mono text-[10px] text-[#3f403b]",
        className,
      )}
    >
      {children}
    </kbd>
  );
}
