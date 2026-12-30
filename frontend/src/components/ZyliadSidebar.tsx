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
  BellIcon,
  CameraIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CoinIcon,
  EditIcon,
  FilmIcon,
  HomeIcon,
  ImagesIcon,
  LayersIcon,
  LogoutIcon,
  MoreHorizontalIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SidebarIcon,
  StarIcon,
  UsersIcon,
  VideoIcon,
} from "@pixelitup/react";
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
import { ThemeToggle } from "@/components/ThemeToggle";
import { StudioSearch } from "@/components/StudioSearch";
import { StudioSettings, type SettingsSection } from "@/components/StudioSettings";
import { api } from "@/lib/api";
import { categoryNavLabel, mainCategories } from "@/lib/categories";
import { signOutAndClear } from "@/lib/logoutCleanup";
import type { CategorySlug } from "@/lib/studio-icons";
import type { MeResponse, NotificationItem, Project } from "@/lib/types";
import { workspaceProjectHref } from "@/components/workspace/workspaceNav";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "zyliad-sidebar";
const LEGACY_STORAGE_KEY = "zyliad-notion-sidebar";
const MIN_WIDTH = 232;
const MAX_WIDTH = 332;
const DEFAULT_WIDTH = 288;
const LEGACY_DEFAULT_WIDTHS = [228, 300];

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
    const storedWidth = Number(parsed.width) || DEFAULT_WIDTH;
    // Older builds used a 228px default (up to 300px); move that default to the
    // Mistral-style 288px rail while keeping every custom width intact.
    const width =
      LEGACY_DEFAULT_WIDTHS.includes(storedWidth) || storedWidth === 0
        ? DEFAULT_WIDTH
        : Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, storedWidth));
    return withFavoritesSection({ ...parsed, width });
  } catch {
    return withFavoritesSection(defaultPrefs);
  }
}

function writePrefs(prefs: SidebarPrefs) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  window.localStorage.removeItem(LEGACY_STORAGE_KEY);
}

function workspaceInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Z";
  const letters =
    parts.length === 1 ? parts[0].slice(0, 2) : `${parts[0][0]}${parts[1][0]}`;
  return letters.toUpperCase();
}

const Z_ROWS = [
  "11111111",
  "00000110",
  "00001100",
  "00011000",
  "00110000",
  "01100000",
  "11000000",
  "11111111",
];

function PixelZ() {
  return (
    <svg viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true" focusable="false" fill="currentColor">
      {Z_ROWS.flatMap((row, y) =>
        [...row].map((cell, x) =>
          cell === "1" ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" /> : null,
        ),
      )}
    </svg>
  );
}

const PIXEL_METER = ["#f9b000", "#fb8c00", "#f7650a", "#ef3a16", "#e11d2e"];

function PixelMeter() {
  return (
    <span className="zy-sb-meter" aria-hidden="true">
      {PIXEL_METER.map((color) => (
        <span key={color} style={{ background: color }} />
      ))}
    </span>
  );
}

/** Pixel-art icon set for the sidebar (16x16 grid), shared with the landing. */
const STUDIO_PIXEL_ICONS = {
  home: HomeIcon,
  credits: CoinIcon,
  search: SearchIcon,
  inbox: BellIcon,
  sidebar: SidebarIcon,
  series: LayersIcon,
  video: VideoIcon,
  production: CameraIcon,
  edit: EditIcon,
  characters: UsersIcon,
  content: ImagesIcon,
  film: FilmIcon,
  plus: PlusIcon,
  star: StarIcon,
  more: MoreHorizontalIcon,
  settings: SettingsIcon,
  check: CheckIcon,
  logout: LogoutIcon,
  chevronDown: ChevronDownIcon,
  chevronRight: ChevronRightIcon,
} as const;

type StudioPixelIconName = keyof typeof STUDIO_PIXEL_ICONS;

const CATEGORY_PIXEL_ICON: Record<CategorySlug, StudioPixelIconName> = {
  series: "series",
  video: "video",
  production: "production",
  edit: "edit",
  characters: "characters",
  content: "content",
};

function StudioPixelIcon({
  name,
  size = 16,
  className,
}: {
  name: StudioPixelIconName;
  size?: number;
  className?: string;
}) {
  const Icon = STUDIO_PIXEL_ICONS[name];
  return <Icon size={size} animate={false} className={className} />;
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
  const hasUnread = notifications.some((item) => !item.read_at);
  const favoriteItems = mainCategories.filter((item) =>
    prefs.favorites.includes(item.slug),
  );
  const studioItems = mainCategories.filter(
    (item) => !prefs.favorites.includes(item.slug),
  );

  async function logout() {
    await signOutAndClear();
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

  const sidebar = (
    <aside
      className={cn("zy-sb relative flex h-full flex-col overflow-hidden", prefs.collapsed && peek && "zy-sb-peek fixed inset-y-0 left-0 z-50")}
      style={{ width: prefs.width }}
      onMouseLeave={() => {
        if (prefs.collapsed) setPeek(false);
      }}
    >
      <div className="zy-sb-head">
        <Link
          href="/studio"
          className="zy-sb-brand"
          aria-label="Zyliad Studio"
        >
          <span className="zy-sb-logo" aria-hidden="true">
            <PixelZ />
          </span>
          <span className="zy-sb-brand-text">Studio</span>
        </Link>
        <div className="zy-sb-head-actions">
          <button
            type="button"
            aria-label={t.search}
            onClick={() => setSearchOpen(true)}
            className="zy-sb-iconbtn"
          >
            <StudioPixelIcon name="search" />
          </button>
          <button
            type="button"
            aria-label={t.inbox}
            onClick={() => setInboxOpen(true)}
            className="zy-sb-iconbtn"
          >
            <StudioPixelIcon name="inbox" />
            {hasUnread && <span className="zy-sb-dot" aria-hidden="true" />}
          </button>
          <button
            type="button"
            aria-label={t.collapseSidebar}
            onClick={() => persist({ ...prefs, collapsed: true })}
            className="zy-sb-iconbtn"
          >
            <StudioPixelIcon name="sidebar" />
          </button>
        </div>
      </div>

      <nav className="zy-sb-scroll" aria-label={t.studio}>
        <NavRow
          icon="home"
          label={t.home}
          href="/studio"
          active={pathname === "/studio"}
        />
        <NavRow
          icon="credits"
          label={t.credits}
          href="/studio/credits"
          active={pathname === "/studio/credits"}
          trailing={credits ?? me?.credits}
        />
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
                icon={CATEGORY_PIXEL_ICON[item.slug as CategorySlug]}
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
            <p className="zy-sb-empty">{t.allInFavorites}</p>
          ) : (
            studioItems.map((item) => (
              <PageRow
                key={item.slug}
                href={item.href}
                label={categoryNavLabel(item, locale)}
                icon={CATEGORY_PIXEL_ICON[item.slug as CategorySlug]}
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
          onAdd={() => router.push("/studio/projects")}
        >
          {projects.length === 0 ? (
            <button
              type="button"
              onClick={() => router.push("/studio/projects")}
              className="zy-sb-row zy-sb-row-muted"
            >
              <span className="zy-sb-row-icon">
                <StudioPixelIcon name="plus" />
              </span>
              <span className="zy-sb-row-label">{t.createFilm}</span>
            </button>
          ) : (
            <>
              {projects.slice(0, 6).map((project) => (
                <PageRow
                  key={project.id}
                  href={workspaceProjectHref(project.id)}
                  label={project.title}
                  icon="film"
                  active={
                    pathname === `/studio/workspace/${project.id}` ||
                    pathname.startsWith(`/studio/workspace/${project.id}/`)
                  }
                />
              ))}
              <PageRow
                href="/studio/projects"
                label={locale === "en" ? "All projects" : "Tous les projets"}
                icon="film"
                active={pathname === "/studio/projects"}
              />
            </>
          )}
        </Section>
      </nav>

      <div className="zy-sb-foot">
        <Link href="/studio/credits" className="zy-sb-credits">
          <StudioPixelIcon name="credits" size={20} className="zy-sb-credits-icon" />
          <span className="zy-sb-credits-label">{t.credits}</span>
          <PixelMeter />
        </Link>

        <div className="zy-sb-account-row">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="zy-sb-ws">
                <span className="zy-sb-avatar" aria-hidden="true">
                  {workspaceInitials(workspaceName)}
                </span>
                <span className="zy-sb-ws-copy">
                  <span className="zy-sb-ws-name">{workspaceName}</span>
                  <span className="zy-sb-ws-sub">{me?.email ?? t.account}</span>
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              side="top"
              align="start"
              sideOffset={8}
              className="zy-sb-menu zy-sb-ws-menu"
            >
              <DropdownMenuLabel className="zy-sb-menu-label">
                {me?.email ?? t.account}
              </DropdownMenuLabel>
              <DropdownMenuItem className="zy-sb-ws-current">
                <span className="zy-sb-avatar zy-sb-avatar-sm" aria-hidden="true">
                  {workspaceInitials(workspaceName)}
                </span>
                <span className="min-w-0 flex-1 truncate">{workspaceName}</span>
                <StudioPixelIcon name="check" className="zy-sb-check" />
              </DropdownMenuItem>
              <DropdownMenuSeparator className="zy-sb-menu-sep" />
              <DropdownMenuItem onClick={() => setSettingsOpen(true)}>
                <StudioPixelIcon name="settings" />
                {t.settings}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push("/studio/credits")}>
                <StudioPixelIcon name="credits" />
                {t.credits}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push("/studio/production")}>
                <StudioPixelIcon name="plus" />
                {t.newProduction}
              </DropdownMenuItem>
              <DropdownMenuSeparator className="zy-sb-menu-sep" />
              <DropdownMenuItem onClick={logout}>
                <StudioPixelIcon name="logout" />
                {t.logout}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <ThemeToggle placement="sidebar" />
        </div>
      </div>

      <button
        type="button"
        aria-label={t.resizeSidebar}
        onMouseDown={(event: ReactMouseEvent) => {
          event.preventDefault();
          resizing.current = true;
        }}
        className="zy-sb-resize"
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
          "relative hidden h-full shrink-0 transition-[width] duration-200 ease-out lg:block",
          prefs.collapsed && !peek ? "w-0 overflow-hidden" : "",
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
                      router.push(workspaceProjectHref(item.data.project_id));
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
  icon,
  label,
  href,
  active,
  trailing,
  onClick,
}: {
  icon: StudioPixelIconName;
  label: string;
  href?: string;
  active?: boolean;
  trailing?: string | number;
  onClick?: () => void;
}) {
  const className = cn("zy-sb-row", active && "is-active");
  const content = (
    <>
      <span className="zy-sb-row-icon">
        <StudioPixelIcon name={icon} />
      </span>
      <span className="zy-sb-row-label">{label}</span>
      {trailing !== undefined && <span className="zy-sb-row-trail">{trailing}</span>}
    </>
  );
  if (href) {
    return (
      <Link href={href} className={className} aria-current={active ? "page" : undefined}>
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
  children: ReactNode;
}) {
  return (
    <div className="zy-sb-section" data-open={open ? "true" : "false"}>
      <div className="zy-sb-section-head">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="zy-sb-section-toggle"
        >
          <span>{title}</span>
          <StudioPixelIcon
            name={open ? "chevronDown" : "chevronRight"}
            className="zy-sb-section-chev"
          />
        </button>
        {onAdd && (
          <button
            type="button"
            aria-label={`Ajouter dans ${title}`}
            onClick={onAdd}
            className="zy-sb-addbtn"
          >
            <StudioPixelIcon name="plus" />
          </button>
        )}
      </div>
      {open && <div className="zy-sb-rows">{children}</div>}
    </div>
  );
}

function PageRow({
  href,
  label,
  icon,
  active,
  favorite,
  onFavorite,
  nested,
}: {
  href: string;
  label: string;
  icon?: StudioPixelIconName;
  active?: boolean;
  favorite?: boolean;
  onFavorite?: () => void;
  nested?: {
    href: string;
    label: string;
    icon?: StudioPixelIconName;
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
  const glyph = icon ?? "film";

  useEffect(() => {
    if (childActive) setOpen(true);
  }, [childActive]);

  return (
    <div>
      <div className={cn("zy-sb-row zy-sb-pagerow", active && "is-active")}>
        {nested ? (
          <button
            type="button"
            aria-label={open ? t.collapse : t.expand}
            onClick={() => setOpen((value) => !value)}
            className="zy-sb-row-chev"
          >
            <StudioPixelIcon name={open ? "chevronDown" : "chevronRight"} />
          </button>
        ) : null}
        <span className="zy-sb-row-icon">
          <StudioPixelIcon name={glyph} />
        </span>
        <Link
          href={href}
          className="zy-sb-row-link"
          aria-current={active ? "page" : undefined}
        >
          {label}
        </Link>
        <div className={cn("zy-sb-row-actions", menuOpen && "is-open")}>
          {onFavorite && (
            <button
              type="button"
              aria-label={t.favorite}
              onClick={onFavorite}
              className="zy-sb-actbtn"
            >
              <StudioPixelIcon
                name="star"
                className={favorite ? "zy-sb-star-on" : undefined}
              />
            </button>
          )}
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild>
              <button type="button" aria-label={t.open} className="zy-sb-actbtn">
                <StudioPixelIcon name="more" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              side="right"
              align="start"
              sideOffset={6}
              className="zy-sb-menu zy-sb-menu-sm"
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
            className="zy-sb-actbtn"
          >
            <StudioPixelIcon name="plus" />
          </button>
        </div>
      </div>
      {nested && open && (
        <div className="zy-sb-nested">
          {nested.length === 0 ? (
            <p className="zy-sb-empty">{t.emptyNested}</p>
          ) : (
            nested.map((child) => (
              <PageRow
                key={child.href}
                href={child.href}
                label={child.label}
                icon={child.icon ?? "film"}
                active={pathname === child.href}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}
