"use client";

import Link from "next/link";
import {
  Bot,
  House,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
} from "lucide-react";
import { workspaceHref } from "@/components/workspace/workspaceNav";
import { cn } from "@/lib/utils";

type WorkspaceIconRailProps = {
  projectId: string | null;
  collapsed: boolean;
  searchOpen: boolean;
  onToggleSidebar: () => void;
  onSearch: () => void;
};

const railButton =
  "grid size-8 place-items-center rounded-md text-[#b3b3b3] outline-none transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-[#d1fe17] focus-visible:ring-offset-2 focus-visible:ring-offset-[#212121]";

export function WorkspaceIconRail({
  projectId,
  collapsed,
  searchOpen,
  onToggleSidebar,
  onSearch,
}: WorkspaceIconRailProps) {
  return (
    <nav
      aria-label="Workspace tools"
      className="flex h-full w-11 shrink-0 flex-col items-center gap-1 bg-[#212121] py-2"
    >
      <button
        type="button"
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        aria-expanded={!collapsed}
        aria-controls="workspace-sidebar"
        onClick={onToggleSidebar}
        className={railButton}
      >
        {collapsed ? (
          <PanelLeftOpen size={16} strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <PanelLeftClose size={16} strokeWidth={1.75} aria-hidden="true" />
        )}
      </button>
      <Link href="/studio" aria-label="Home" className={railButton}>
        <House size={16} strokeWidth={1.75} aria-hidden="true" />
      </Link>
      <button
        type="button"
        aria-label="Search workspace"
        aria-expanded={searchOpen}
        aria-controls="workspace-search"
        onClick={onSearch}
        className={cn(railButton, searchOpen && "bg-white/[0.08] text-white")}
      >
        <Search size={16} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <Link
        href={projectId ? workspaceHref(projectId, "agents") : "/studio/workspace"}
        aria-label="Agents"
        className={railButton}
      >
        <Bot size={16} strokeWidth={1.75} aria-hidden="true" />
      </Link>
    </nav>
  );
}
