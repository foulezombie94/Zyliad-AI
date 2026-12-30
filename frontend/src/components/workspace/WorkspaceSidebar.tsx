"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Hash, Plus } from "lucide-react";
import {
  isWorkspaceNavActive,
  workspaceHref,
  workspaceNavFor,
} from "@/components/workspace/workspaceNav";
import { cn } from "@/lib/utils";

export type WorkspacePageItem = {
  id: string;
  title: string;
};

type WorkspaceSidebarProps = {
  id?: string;
  projectId: string | null;
  projectName: string;
  workspaceName: string;
  pages: WorkspacePageItem[];
  activePageId: string;
  onSelectPage: (id: string) => void;
  onAddPage: () => void;
  onNavigate?: () => void;
};

export function WorkspaceSidebar({
  id = "workspace-sidebar",
  projectId,
  projectName,
  workspaceName,
  pages,
  activePageId,
  onSelectPage,
  onAddPage,
  onNavigate,
}: WorkspaceSidebarProps) {
  const pathname = usePathname();
  const navItems = projectId ? workspaceNavFor(projectId) : [];
  const agentsHref = projectId ? workspaceHref(projectId, "agents") : "/studio/workspace";

  return (
    <aside
      id={id}
      className="flex h-full w-[232px] shrink-0 flex-col border-r border-[#202020] bg-[#141414]"
    >
      <div className="flex items-center px-3 pt-2.5 pb-2">
        <Link
          href={agentsHref}
          onClick={onNavigate}
          className="inline-flex h-7 items-center rounded-full bg-[#d1fe17] px-2.5 text-[12px] font-semibold text-[#1a1a1a] outline-none hover:bg-[#e1fe68] focus-visible:ring-2 focus-visible:ring-[#d1fe17] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141414]"
        >
          Agents
        </Link>
      </div>

      <div className="px-3 pb-3">
        <p className="flex min-w-0 items-center gap-1.5 text-[13px] font-medium text-white">
          <Hash size={13} strokeWidth={2} className="shrink-0 text-[#8a8a8a]" aria-hidden="true" />
          <span className="truncate">{projectName}</span>
        </p>
        <p className="mt-0.5 truncate pl-[19px] text-[12px] text-[#8a8a8a]">
          {workspaceName}
        </p>
      </div>

      <nav aria-label="Workspace" className="min-h-0 flex-1 overflow-y-auto px-2">
        <ul className="flex flex-col gap-0.5">
          {navItems.map((item) => {
            const active = isWorkspaceNavActive(pathname, item);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={onNavigate}
                  className={cn(
                    "flex h-8 items-center gap-2 rounded-md px-2 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-[#d1fe17] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141414]",
                    active
                      ? "bg-white/[0.08] font-medium text-white"
                      : "text-[#c8c8c8] hover:bg-white/[0.05] hover:text-white",
                  )}
                >
                  <Icon size={15} strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="mt-5">
          <div className="mb-1 flex items-center justify-between px-2">
            <p className="text-[12px] text-[#8a8a8a]">Pages</p>
            <button
              type="button"
              aria-label="Add page"
              onClick={onAddPage}
              className="grid size-6 place-items-center rounded-md text-[#8a8a8a] outline-none hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-[#d1fe17] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141414]"
            >
              <Plus size={14} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <ul className="flex flex-col gap-0.5">
            {pages.map((page) => {
              const active = page.id === activePageId;
              return (
                <li key={page.id}>
                  <button
                    type="button"
                    aria-current={active ? "true" : undefined}
                    onClick={() => onSelectPage(page.id)}
                    className={cn(
                      "flex h-8 w-full items-center rounded-md px-2 text-left text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-[#d1fe17] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141414]",
                      active
                        ? "bg-white/[0.08] text-white"
                        : "text-[#c8c8c8] hover:bg-white/[0.05] hover:text-white",
                    )}
                  >
                    <span className="truncate">{page.title}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="mt-5 pb-4">
          <p className="mb-1 px-2 text-[12px] text-[#8a8a8a]">Outline</p>
          <p className="flex h-8 items-center rounded-md px-2 text-[13px] text-[#c8c8c8]">
            <span className="mr-2 text-[#8a8a8a]">2.</span>
            Timeline
          </p>
        </div>
      </nav>
    </aside>
  );
}
