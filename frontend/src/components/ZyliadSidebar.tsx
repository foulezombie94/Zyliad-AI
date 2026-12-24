"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import {
  BellRing,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Coins,
  Command,
  Ellipsis,
  FilePlay,
  House,
  PanelLeft,
  PanelLeftOpen,
  Plus,
  Search,
  Settings2,
  Sparkles,
  SquarePen,
  Star,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLanguage } from "@/components/LanguageProvider";
import { StudioGlyph } from "@/components/StudioGlyph";
import { StudioSearch } from "@/components/StudioSearch";
import { StudioSettings, type SettingsSection } from "@/components/StudioSettings";
import { api } from "@/lib/api";
import { categoryNavLabel, mainCategories } from "@/lib/categories";
import { createClient } from "@/lib/supabase/client";
import {
  categoryIcons,
  categoryTones,
  type CategorySlug,
} from "@/lib/studio-icons";
import type { MeResponse, NotificationItem, Project } from "@/lib/types";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "zyliad-sidebar";
const LEGACY_STORAGE_KEY = "zyliad-notion-sidebar";
const MIN_WIDTH = 208;
const MAX_WIDTH = 300;
const DEFAULT_WIDTH = 228;

type SidebarPrefs = {
  width: number;
  collapsed: boolean;
  favorites: string[];
  openSections: Record<string, boolean>;
};

const defaultPrefs: SidebarPrefs = {
  width: DEFAULT_WIDTH,
  collapsed: false,
  favorites: ["video", "production"],
  openSections: {
    favorites: true,
    studio: true,
    films: true,
  },
};

function withFavoritesSection(prefs: SidebarPrefs): SidebarPrefs {
  return {
    ...prefs,
    openSections: {
      ...prefs.openSections,
      favorites: prefs.favorites.length > 0,
    },
  };
}

function readPrefs(): SidebarPrefs {
  if (typeof window === "undefined") return defaultPrefs;
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return withFavoritesSection(defaultPrefs);
    const parsed = { ...defaultPrefs, ...JSON.parse(raw) } as SidebarPrefs;
    return withFavoritesSection({
      ...parsed,
      width: Math.min(
        MAX_WIDTH,
        Math.max(MIN_WIDTH, parsed.width === 300 ? DEFAULT_WIDTH : parsed.width || DEFAULT_WIDTH),
      ),
    });
  } catch {
    return withFavoritesSection(defaultPrefs);
  }
}

function writePrefs(prefs: SidebarPrefs) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  window.localStorage.removeItem(LEGACY_STORAGE_KEY);
}

export function ZyliadSidebar({
  credits,
  onCredits,
}: {
  credits?: number;
  onCredits?: (value: number) => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locale, t } = useLanguage();
  const [prefs, setPrefs] = useState<SidebarPrefs>(defaultPrefs);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsParam = searchParams.get("settings");
  const settingsSection: SettingsSection =
    settingsParam === "account" || settingsParam === "credits" || settingsParam === "language"
      ? settingsParam
      : "language";
  const [inboxOpen, setInboxOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [peek, setPeek] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const resizing = useRef(false);

  useEffect(() => {
    setPrefs(readPrefs());
  }, []);

  useEffect(() => {
    if (settingsParam === "language" || settingsParam === "account" || settingsParam === "credits") {
      setSettingsOpen(true);
    }
  }, [settingsParam]);

  useEffect(() => {
    api<MeResponse>("/v1/me")
      .then((profile) => {
        setMe(profile);
        onCredits?.(profile.credits);
      })
      .catch(() => undefined);
    api<Project[]>("/v1/projects")
      .then(setProjects)
      .catch(() => undefined);
    api<NotificationItem[]>("/v1/notifications")
      .then(setNotifications)
      .catch(() => undefined);
  }, [onCredits, pathname]);

  const persist = useCallback((next: SidebarPrefs) => {
    setPrefs(next);
    writePrefs(next);
    window.dispatchEvent(new Event("zyliad-sidebar-change"));
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key === "\\") {
        event.preventDefault();
        persist({ ...prefs, collapsed: !prefs.collapsed });
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    }
    function onToggle() {
      persist({ ...prefs, collapsed: !prefs.collapsed });
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("zyliad-sidebar-toggle", onToggle);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("zyliad-sidebar-toggle", onToggle);
    };
  }, [persist, prefs]);

  useEffect(() => {
    function onMove(event: MouseEvent) {
      if (!resizing.current) return;
      const width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, event.clientX));
      setPrefs((current) => ({ ...current, width }));
    }
    function onUp() {
      if (!resizing.current) return;
      resizing.current = false;
      setPrefs((current) => {
        writePrefs(current);
        return current;
      });
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

  const workspaceName = me?.display_name || "Studio Zyliad";
  const favoriteItems = mainCategories.filter((item) =>
    prefs.favorites.includes(item.slug),
  );
  const studioItems = mainCategories.filter(
    (item) => !prefs.favorites.includes(item.slug),
  );

  async function logout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  function toggleSection(id: string) {
    persist({
      ...prefs,
      openSections: { ...prefs.openSections, [id]: !prefs.openSections[id] },
    });
  }

  function toggleFavorite(slug: string) {
    const favorites = prefs.favorites.includes(slug)
      ? prefs.favorites.filter((item) => item !== slug)
      : [...prefs.favorites, slug];
    persist({
      ...prefs,
      favorites,
      openSections: {
        ...prefs.openSections,
        favorites: favorites.length > 0,
      },
    });
  }

  const visible = !prefs.collapsed || peek || mobileOpen;

  const sidebar = (
    <aside
      className={cn(
        "relative flex h-full flex-col overflow-hidden bg-[#202020] text-[#d4d4d4]",
        prefs.collapsed && peek && "fixed inset-y-0 left-0 z-50 shadow-2xl",
      )}
      style={{ width: prefs.width }}
      onMouseLeave={() => {
        if (prefs.collapsed) setPeek(false);
      }}
    >
      <div className="flex h-11 items-center gap-1 px-2">
        <Link
          href="/studio"
          className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1 hover:bg-white/[0.055]"
        >
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-[6px] bg-[#d1fe17] text-[11px] font-bold text-[#1a1a1a]">
            Z
          </span>
          <span className="truncate text-[14px] font-semibold text-[#f1f1f1]">
            Zyliad
          </span>
        </Link>
        <button
          type="button"
          aria-label={t.inbox}
          onClick={() => setInboxOpen(true)}
          className="grid h-7 w-7 place-items-center rounded-md text-[#c4c4c4] hover:bg-white/[0.055] hover:text-white"
        >
          <BellRing size={16} strokeWidth={2} />
        </button>
        <button
          type="button"
          aria-label={t.newPage}
          onClick={() => router.push("/studio/production")}
          className="grid h-7 w-7 place-items-center rounded-md text-[#c4c4c4] hover:bg-white/[0.055] hover:text-white"
        >
          <SquarePen size={16} strokeWidth={2} />
        </button>
        <button
          type="button"
          aria-label={t.collapseSidebar}
          onClick={() => persist({ ...prefs, collapsed: true })}
          className="grid h-7 w-7 place-items-center rounded-md text-[#c4c4c4] hover:bg-white/[0.055] hover:text-white"
        >
          <PanelLeft size={16} strokeWidth={2} />
        </button>
      </div>

      <div className="px-2 pt-1">
        <NavRow
          icon={Search}
          label={t.search}
          hint={
            <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-[#7a7a7a]">
              <Command size={11} strokeWidth={2} />
              K
            </span>
          }
          onClick={() => setSearchOpen(true)}
        />
      </div>

      <div className="px-2 pt-2 pb-1">
        <NavRow
          icon={House}
          label={t.home}
          href="/studio"
          active={pathname === "/studio"}
        />
        <NavRow
          icon={Coins}
          label={t.credits}
          href="/studio/credits"
          active={pathname === "/studio/credits"}
          trailing={credits ?? me?.credits}
        />
        <NavRow
          icon={Sparkles}
          label={t.askTitle}
          href="/studio/ask"
          active={pathname === "/studio/ask" || pathname.startsWith("/studio/ask/")}
        />
      </div>

      <div className="studio-scroll min-h-0 flex-1 overflow-y-auto px-2 pt-1 pb-3">
        {favoriteItems.length > 0 && (
          <Section
            title={t.favorites}
            open={prefs.openSections.favorites}
            onToggle={() => toggleSection("favorites")}
          >
            {favoriteItems.map((item) => (
              <PageRow
                key={item.slug}
                href={item.href}
                label={categoryNavLabel(item, locale)}
                icon={categoryIcons[item.slug as CategorySlug]}
                tone={categoryTones[item.slug as CategorySlug]}
                active={pathname === item.href || pathname.startsWith(`${item.href}/`)}
                favorite
                onFavorite={() => toggleFavorite(item.slug)}
              />
            ))}
          </Section>
        )}

        <Section
          title={t.categories}
          open={prefs.openSections.studio}
          onToggle={() => toggleSection("studio")}
          onAdd={() => router.push("/studio/production")}
        >
          {studioItems.length === 0 ? (
            <p className="px-2 py-1 text-[12px] text-[#9b9b9b]">
              {t.allInFavorites}
            </p>
          ) : (
            studioItems.map((item) => (
              <PageRow
                key={item.slug}
                href={item.href}
                label={categoryNavLabel(item, locale)}
                icon={categoryIcons[item.slug as CategorySlug]}
                tone={categoryTones[item.slug as CategorySlug]}
                active={pathname === item.href || pathname.startsWith(`${item.href}/`)}
                favorite={false}
                onFavorite={() => toggleFavorite(item.slug)}
              />
            ))
          )}
        </Section>

        <Section
          title={t.films}
          open={prefs.openSections.films ?? true}
          onToggle={() => toggleSection("films")}
          onAdd={() => router.push("/studio/production")}
        >
          {projects.length === 0 ? (
            <button
              type="button"
              onClick={() => router.push("/studio/production")}
              className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-[14px] text-[#9b9b9b] hover:bg-white/[0.055]"
            >
              <Plus size={14} strokeWidth={1.9} />
              {t.createFilm}
            </button>
          ) : (
            projects.map((project) => (
              <PageRow
                key={project.id}
                href={`/studio/projects/${project.id}`}
                label={project.title}
                icon={FilePlay}
                tone="sky"
                active={pathname === `/studio/projects/${project.id}`}
              />
            ))
          )}
        </Section>
      </div>

      <div className="shrink-0 border-t border-white/[0.06] px-2 pt-2 pb-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex h-10 w-full items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2 text-left hover:bg-white/[0.055]"
            >
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-[6px] bg-[#d1fe17] text-[11px] font-bold text-[#1a1a1a]">
                Z
              </span>
              <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-[#f1f1f1]">
                {workspaceName}
              </span>
              <ChevronsUpDown size={14} strokeWidth={2} className="shrink-0 text-[#b0b0b0]" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="top"
            align="start"
            className="w-[var(--radix-dropdown-menu-trigger-width)] border-white/10 bg-[#252525] text-[#d4d4d4]"
          >
            <DropdownMenuLabel className="text-[12px] font-normal text-[#9b9b9b]">
              {me?.email ?? t.account}
            </DropdownMenuLabel>
            <DropdownMenuItem className="gap-2">
              <span className="grid h-5 w-5 place-items-center rounded-[5px] bg-[#d1fe17] text-[10px] font-bold text-[#1a1a1a]">
                Z
              </span>
              <span className="flex-1 truncate">{workspaceName}</span>
              <Check size={14} strokeWidth={2} className="text-[#d1fe17]" />
            </DropdownMenuItem>
            <DropdownMenuSeparator className="bg-white/10" />
            <DropdownMenuItem onClick={() => setSettingsOpen(true)}>
              <Settings2 size={14} strokeWidth={1.9} />
              {t.settings}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => router.push("/studio/credits")}>
              <Coins size={14} strokeWidth={1.9} />
              {t.credits}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => router.push("/studio/production")}>
              <Plus size={14} strokeWidth={1.9} />
              {t.newProduction}
            </DropdownMenuItem>
            <DropdownMenuSeparator className="bg-white/10" />
            <DropdownMenuItem onClick={logout}>{t.logout}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <button
        type="button"
        aria-label={t.resizeSidebar}
        onMouseDown={(event: ReactMouseEvent) => {
          event.preventDefault();
          resizing.current = true;
        }}
        className="absolute inset-y-0 right-0 w-1 cursor-col-resize hover:bg-[#d1fe17]/40"
      />
    </aside>
  );

  return (
    <>
      <div
        className="fixed inset-y-0 left-0 z-40 hidden w-2 lg:block"
        onMouseEnter={() => {
          if (prefs.collapsed) setPeek(true);
        }}
      />

      <div
        className={cn(
          "relative hidden h-full shrink-0 border-r border-white/[0.06] transition-[width] duration-200 lg:block",
          prefs.collapsed && !peek ? "w-0 overflow-hidden border-r-0" : "",
        )}
        style={{ width: prefs.collapsed && !peek ? 0 : prefs.collapsed && peek ? 0 : prefs.width }}
      >
        {!prefs.collapsed && sidebar}
      </div>
      {prefs.collapsed && peek && <div className="hidden lg:block">{sidebar}</div>}

      <StudioSearch
        open={searchOpen}
        onOpenChange={setSearchOpen}
        projects={projects}
        onNavigate={(href) => router.push(href)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <StudioSettings
        open={settingsOpen}
        initialSection={settingsSection}
        onOpenChange={(open) => {
          setSettingsOpen(open);
          if (!open && settingsParam) {
            router.replace(pathname);
          }
        }}
      />

      <Dialog open={inboxOpen} onOpenChange={setInboxOpen}>
        <DialogContent
          overlayClassName="bg-black/70 supports-backdrop-filter:backdrop-blur-md"
          className="gap-0 overflow-hidden rounded-2xl border-0 bg-[#161616] p-0 text-white ring-1 ring-white/10 sm:max-w-md"
        >
          <div className="border-b border-white/[0.06] px-4 py-3">
            <DialogTitle className="text-[15px] text-white">{t.inbox}</DialogTitle>
            <DialogDescription className="mt-1 text-[12px] text-[#8a8a8a]">
              {t.inboxHint}
            </DialogDescription>
          </div>
          <div className="max-h-[420px] overflow-y-auto px-2 py-2">
            {notifications.length === 0 ? (
              <div className="px-2 py-10 text-center">
                <p className="text-sm text-white">{t.inboxEmpty}</p>
                <p className="mt-1 text-xs text-[#8a8a8a]">{t.inboxEmptyHint}</p>
              </div>
            ) : (
              notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="mb-1 w-full rounded-xl px-3 py-3 text-left hover:bg-white/[0.04]"
                  onClick={() => {
                    api(`/v1/notifications/${item.id}/read`, { method: "POST" }).catch(
                      () => undefined,
                    );
                    setNotifications((current) =>
                      current.map((entry) =>
                        entry.id === item.id
                          ? { ...entry, read_at: new Date().toISOString() }
                          : entry,
                      ),
                    );
                    if (item.data.project_id) {
                      setInboxOpen(false);
                      router.push(`/studio/projects/${item.data.project_id}`);
                    }
                  }}
                >
                  <p className="text-sm text-white">{item.title}</p>
                  {item.body && (
                    <p className="mt-1 text-xs text-[#8a8a8a]">{item.body}</p>
                  )}
                </button>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function NavRow({
  icon: Icon,
  label,
  href,
  active,
  hint,
  trailing,
  onClick,
}: {
  icon: typeof House;
  label: string;
  href?: string;
  active?: boolean;
  hint?: ReactNode;
  trailing?: string | number;
  onClick?: () => void;
}) {
  const className = cn(
    "flex h-7 w-full items-center gap-2 rounded-md px-2 text-[13px]",
    active ? "bg-white/[0.08] font-medium text-white" : "text-[#d4d4d4] hover:bg-white/[0.055]",
  );
  const content = (
    <>
      <StudioGlyph icon={Icon} active={active} size="sm" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {hint && <span className="text-[11px] text-[#6f6f6f]">{hint}</span>}
      {trailing !== undefined && (
        <span className="font-mono text-[11px] text-[#9b9b9b]">{trailing}</span>
      )}
    </>
  );
  if (href) {
    return (
      <Link href={href} className={className}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={className}>
      {content}
    </button>
  );
}

function Section({
  title,
  open,
  onToggle,
  onAdd,
  children,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  onAdd?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-4 first:mt-1">
      <div className="group flex h-7 items-center px-2">
        <button
          type="button"
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-center gap-1 text-[12px] font-medium text-[#9b9b9b] hover:text-white"
        >
          {open ? <ChevronDown size={12} strokeWidth={2} /> : <ChevronRight size={12} strokeWidth={2} />}
          {title}
        </button>
        {onAdd && (
          <button
            type="button"
            aria-label={`Ajouter dans ${title}`}
            onClick={onAdd}
            className="hidden h-5 w-5 place-items-center rounded text-[#9b9b9b] hover:bg-white/[0.055] group-hover:grid"
          >
            <Plus size={13} strokeWidth={1.9} />
          </button>
        )}
      </div>
      {open && <div className="mt-0.5">{children}</div>}
    </div>
  );
}

function PageRow({
  href,
  label,
  icon: Icon,
  tone,
  active,
  favorite,
  onFavorite,
  nested,
}: {
  href: string;
  label: string;
  icon?: typeof House;
  tone?: "lime" | "gold" | "sky" | "violet" | "rose" | "mint" | "neutral";
  active?: boolean;
  favorite?: boolean;
  onFavorite?: () => void;
  nested?: {
    href: string;
    label: string;
    icon?: typeof House;
    tone?: "lime" | "gold" | "sky" | "violet" | "rose" | "mint" | "neutral";
  }[];
}) {
  const pathname = usePathname();
  const { t } = useLanguage();
  const childActive = Boolean(
    nested?.some((child) => pathname === child.href || pathname.startsWith(`${child.href}/`)),
  );
  const [open, setOpen] = useState(Boolean(nested?.length) || childActive);
  const [menuOpen, setMenuOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (childActive) setOpen(true);
  }, [childActive]);

  return (
    <div>
      <div
        className={cn(
          "group flex h-7 items-center rounded-md pr-1",
          active ? "bg-white/[0.08]" : "hover:bg-white/[0.055]",
        )}
      >
        {nested ? (
          <button
            type="button"
            aria-label={open ? t.collapse : t.expand}
            onClick={() => setOpen((value) => !value)}
            className="grid h-6 w-5 shrink-0 place-items-center text-[#9b9b9b]"
          >
            {open ? <ChevronDown size={12} strokeWidth={2} /> : <ChevronRight size={12} strokeWidth={2} />}
          </button>
        ) : null}
        <span className="grid h-6 w-6 shrink-0 place-items-center">
          <StudioGlyph icon={Icon ?? FilePlay} tone={tone ?? "sky"} active={active} size="sm" />
        </span>
        <Link
          href={href}
          className={cn(
            "min-w-0 flex-1 truncate text-[13px]",
            active ? "font-medium text-white" : "text-[#d4d4d4]",
          )}
        >
          {label}
        </Link>
        <div
          className={cn(
            "items-center",
            menuOpen ? "flex" : "hidden group-hover:flex",
          )}
        >
          {onFavorite && (
            <button
              type="button"
              aria-label={t.favorite}
              onClick={onFavorite}
              className="grid h-6 w-6 place-items-center rounded text-[#9b9b9b] hover:bg-white/[0.08]"
            >
              <Star size={13} strokeWidth={1.9} className={favorite ? "fill-[#d1fe17] text-[#d1fe17]" : ""} />
            </button>
          )}
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={t.open}
                className="grid h-6 w-6 place-items-center rounded text-[#9b9b9b] hover:bg-white/[0.08]"
              >
                <Ellipsis size={13} strokeWidth={1.9} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              side="right"
              align="start"
              sideOffset={6}
              className="w-44 border-white/10 bg-[#252525] text-[#d4d4d4]"
            >
              <DropdownMenuItem onClick={() => router.push(href)}>{t.open}</DropdownMenuItem>
              {onFavorite && (
                <DropdownMenuItem onClick={onFavorite}>
                  {favorite ? t.removeFavorite : t.addFavorite}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onClick={() => navigator.clipboard.writeText(`${window.location.origin}${href}`)}
              >
                {t.copyLink}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <button
            type="button"
            aria-label={t.addSubpage}
            onClick={() => router.push("/studio/production")}
            className="grid h-6 w-6 place-items-center rounded text-[#9b9b9b] hover:bg-white/[0.08]"
          >
            <Plus size={13} strokeWidth={1.9} />
          </button>
        </div>
      </div>
      {nested && open && (
        <div className="ml-4">
          {nested.length === 0 ? (
            <p className="px-2 py-1 text-[12px] text-[#9b9b9b]">{t.emptyNested}</p>
          ) : (
            nested.map((child) => (
              <PageRow
                key={child.href}
                href={child.href}
                label={child.label}
                icon={child.icon ?? FilePlay}
                tone={child.tone ?? "sky"}
                active={pathname === child.href}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}
