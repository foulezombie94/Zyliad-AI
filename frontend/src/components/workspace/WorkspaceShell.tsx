"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { X } from "lucide-react";
import { WorkspaceIconRail } from "@/components/workspace/WorkspaceIconRail";
import { WorkspaceSidebar, type WorkspacePageItem } from "@/components/workspace/WorkspaceSidebar";
import { WorkspaceTopBar } from "@/components/workspace/WorkspaceTopBar";
import {
  workspaceNavFor,
  workspaceProjectHref,
  workspaceProjectIdFromPath,
  workspaceSectionFromPath,
} from "@/components/workspace/workspaceNav";
import { WorkspaceProjectContext } from "@/components/workspace/WorkspaceProjectContext";
import { WorkspaceProjectRedirect } from "@/components/workspace/WorkspaceProjectRedirect";
import {
  ensureWorkspaceStore,
  readWorkspacePages,
  setActiveWorkspaceProjectId,
  writeWorkspacePages,
} from "@/components/workspace/workspaceStore";
import { api } from "@/lib/api";
import type { MeResponse, Project } from "@/lib/types";

const SIDEBAR_KEY = "zyliad-workspace-sidebar";

function readCollapsed() {
  try {
    return window.localStorage.getItem(SIDEBAR_KEY) === "collapsed";
  } catch {
    return false;
  }
}

function subscribeCollapsed(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener("zyliad-workspace-sidebar", onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener("zyliad-workspace-sidebar", onStoreChange);
  };
}

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchId = useId();
  const drawerRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLDialogElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const collapsed = useSyncExternalStore(
    subscribeCollapsed,
    readCollapsed,
    () => false,
  );
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const drawerOpen = drawerPath === pathname;
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [shareCopied, setShareCopied] = useState(false);
  const [pages, setPages] = useState<WorkspacePageItem[]>([
    { id: "page-1", title: "Page 1" },
  ]);
  const [activePageId, setActivePageId] = useState("page-1");

  useEffect(() => {
    api<MeResponse>("/v1/me")
      .then(setMe)
      .catch(() => undefined);
    api<Project[]>("/v1/projects")
      .then(setProjects)
      .catch(() => undefined);
  }, [pathname]);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    if (drawerOpen && !dialog.open) dialog.showModal();
    if (!drawerOpen && dialog.open) dialog.close();
  }, [drawerOpen]);

  useEffect(() => {
    const dialog = searchRef.current;
    if (!dialog) return;
    if (searchOpen && !dialog.open) {
      dialog.showModal();
      window.requestAnimationFrame(() => searchInputRef.current?.focus());
    }
    if (!searchOpen && dialog.open) dialog.close();
  }, [searchOpen]);

  const persistCollapsed = useCallback((next: boolean) => {
    try {
      window.localStorage.setItem(SIDEBAR_KEY, next ? "collapsed" : "open");
    } catch {
      /* ignore quota / private mode */
    }
    window.dispatchEvent(new Event("zyliad-workspace-sidebar"));
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key === "\\") {
        event.preventDefault();
        persistCollapsed(!collapsed);
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [collapsed, persistCollapsed]);

  const pathProjectId = workspaceProjectIdFromPath(pathname);
  const requestedProjectId = pathProjectId ?? searchParams.get("project");
  if (requestedProjectId) setActiveWorkspaceProjectId(requestedProjectId);
  const latestProject = useMemo(() => {
    const requested = requestedProjectId
      ? projects.find((project) => project.id === requestedProjectId)
      : undefined;
    if (requested) return requested;
    return [...projects].sort(
      (a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at),
    )[0];
  }, [projects, requestedProjectId]);
  const projectId = latestProject?.id ?? requestedProjectId ?? null;
  const navItems = projectId ? workspaceNavFor(projectId) : [];

  useEffect(() => {
    if (!projectId) return;
    setActiveWorkspaceProjectId(projectId);
    ensureWorkspaceStore(projectId);
    const stored = readWorkspacePages(projectId);
    setPages(stored.map((page) => ({ id: page.id, title: page.title })));
    setActivePageId(stored[0]?.id ?? "page-1");
  }, [projectId]);

  const projectName = latestProject?.title?.trim() || "Untitled project";
  const displayName = me?.display_name?.trim() || "Zyliad";
  const workspaceName = me?.display_name?.trim()
    ? `${me.display_name.trim()}'s Workspace`
    : "Zyliad Workspace";

  const searchResults = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const navHits = navItems.filter((item) =>
      needle ? item.label.toLowerCase().includes(needle) : true,
    );
    const projectHits = projects.filter((project) =>
      needle ? project.title.toLowerCase().includes(needle) : true,
    );
    return { navHits, projectHits };
  }, [navItems, projects, query]);

  async function shareWorkspace() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 1600);
    } catch {
      setShareCopied(false);
    }
  }

  function addPage() {
    const nextIndex = pages.length + 1;
    const next = { id: `page-${nextIndex}`, title: `Page ${nextIndex}` };
    setPages((current) => {
      const updated = [...current, next];
      if (projectId) {
        writeWorkspacePages(
          updated.map((page) => ({
            ...page,
            createdAt: new Date().toISOString(),
          })),
          projectId,
        );
      }
      return updated;
    });
    setActivePageId(next.id);
  }

  function onDrawerClick(event: ReactMouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) setDrawerPath(null);
  }

  function onSearchClick(event: ReactMouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) setSearchOpen(false);
  }

  function renderSidebar(id: string) {
    return (
      <WorkspaceSidebar
        id={id}
        projectId={projectId}
        projectName={projectName}
        workspaceName={workspaceName}
        pages={pages}
        activePageId={activePageId}
        onSelectPage={setActivePageId}
        onAddPage={addPage}
        onNavigate={() => setDrawerPath(null)}
      />
    );
  }

  return (
    <div className="flex h-[100dvh] max-h-[100dvh] flex-col overflow-hidden bg-[#141414] text-white">
      <a
        href="#workspace-main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-[#d1fe17] focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-[#1a1a1a]"
      >
        Skip to content
      </a>
      <WorkspaceTopBar
        projectId={projectId}
        credits={me?.credits}
        displayName={displayName}
        email={me?.email}
        shareCopied={shareCopied}
        drawerOpen={drawerOpen}
        onShare={() => void shareWorkspace()}
        onOpenDrawer={() => setDrawerPath(pathname)}
      />
      <div className="flex min-h-0 min-w-0 flex-1">
        <div className="hidden h-full lg:flex">
          <WorkspaceIconRail
            projectId={projectId}
            collapsed={collapsed}
            searchOpen={searchOpen}
            onToggleSidebar={() => persistCollapsed(!collapsed)}
            onSearch={() => setSearchOpen(true)}
          />
          {collapsed ? null : renderSidebar("workspace-sidebar")}
        </div>
        <main
          id="workspace-main"
          tabIndex={-1}
          className="min-h-0 min-w-0 flex-1 overflow-auto bg-[#141414] outline-none"
        >
          <WorkspaceProjectContext.Provider value={projectId}>
            {pathProjectId ? children : <WorkspaceProjectRedirect section={workspaceSectionFromPath(pathname) ?? undefined} />}
          </WorkspaceProjectContext.Provider>
        </main>
      </div>

      <dialog
        ref={drawerRef}
        id="workspace-drawer"
        aria-label="Workspace navigation"
        className="fixed inset-0 m-0 h-[100dvh] max-h-none w-full max-w-none border-0 bg-transparent p-0 text-white backdrop:bg-black/55 lg:hidden"
        onClose={() => setDrawerPath(null)}
        onClick={onDrawerClick}
      >
        <div className="relative flex h-full w-[min(276px,86dvw)] bg-[#141414] shadow-2xl">
          <WorkspaceIconRail
            projectId={projectId}
            collapsed={false}
            searchOpen={searchOpen}
            onToggleSidebar={() => setDrawerPath(null)}
            onSearch={() => {
              setDrawerPath(null);
              setSearchOpen(true);
            }}
          />
          {renderSidebar("workspace-sidebar-drawer")}
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setDrawerPath(null)}
            className="absolute top-2 right-2 grid size-8 place-items-center rounded-md text-[#b3b3b3] outline-none hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-[#d1fe17]"
          >
            <X size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </dialog>

      <dialog
        ref={searchRef}
        id="workspace-search"
        aria-labelledby={searchId}
        className="fixed top-[12dvh] m-auto w-[min(28rem,calc(100dvw-2rem))] rounded-xl border border-[#2a2a2a] bg-[#1a1a1a] p-0 text-white shadow-2xl backdrop:bg-black/55"
        onClose={() => {
          setSearchOpen(false);
          setQuery("");
        }}
        onClick={onSearchClick}
      >
        <div className="border-b border-[#2a2a2a] px-3 py-2">
          <h2 id={searchId} className="sr-only">
            Search workspace
          </h2>
          <input
            ref={searchInputRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search pages and projects"
            className="h-9 w-full bg-transparent text-[13px] text-white outline-none placeholder:text-[#8a8a8a]"
          />
        </div>
        <div className="max-h-[50dvh] overflow-y-auto p-2">
          <p className="px-2 py-1 text-[12px] text-[#8a8a8a]">Workspace</p>
          <ul>
            {searchResults.navHits.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setSearchOpen(false)}
                  className="flex h-8 items-center rounded-md px-2 text-[13px] text-[#d4d4d4] outline-none hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-[#d1fe17]"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          {searchResults.projectHits.length > 0 ? (
            <>
              <p className="mt-2 px-2 py-1 text-[12px] text-[#8a8a8a]">Projects</p>
              <ul>
                {searchResults.projectHits.slice(0, 8).map((project) => (
                  <li key={project.id}>
                    <Link
                      href={workspaceProjectHref(project.id)}
                      onClick={() => setSearchOpen(false)}
                      className="flex h-8 items-center rounded-md px-2 text-[13px] text-[#d4d4d4] outline-none hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-[#d1fe17]"
                    >
                      <span className="truncate">{project.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      </dialog>
    </div>
  );
}
