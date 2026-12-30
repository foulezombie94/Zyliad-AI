"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Menu, MoreHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  workspaceInitials,
  workspaceTabFromLocation,
  workspaceTabsFor,
} from "@/components/workspace/workspaceNav";
import { cn } from "@/lib/utils";

type WorkspaceTopBarProps = {
  projectId: string | null;
  credits?: number;
  displayName: string;
  email?: string | null;
  shareCopied: boolean;
  drawerOpen: boolean;
  onShare: () => void;
  onOpenDrawer: () => void;
};

const iconButton =
  "grid size-7 place-items-center rounded-md text-[#b3b3b3] outline-none hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-[#d1fe17] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141414]";

export function WorkspaceTopBar({
  projectId,
  credits,
  displayName,
  email,
  shareCopied,
  drawerOpen,
  onShare,
  onOpenDrawer,
}: WorkspaceTopBarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeTab = workspaceTabFromLocation(pathname, searchParams.get("view"));
  const tabs = projectId ? workspaceTabsFor(projectId) : [];

  return (
    <header className="flex h-[42px] shrink-0 items-center gap-2 border-b border-[#202020] bg-[#141414] px-2 sm:px-3">
      <div className="flex min-w-0 items-center gap-1.5">
        <button
          type="button"
          aria-label="Open workspace menu"
          aria-expanded={drawerOpen}
          aria-controls="workspace-drawer"
          onClick={onOpenDrawer}
          className={cn(iconButton, "lg:hidden")}
        >
          <Menu size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <Link
          href="/studio"
          aria-label="Zyliad"
          className="flex items-center gap-1.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[#d1fe17] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141414]"
        >
          <span className="grid size-6 place-items-center rounded-md bg-[#d1fe17] text-[11px] font-bold text-[#1a1a1a]">
            Z
          </span>
          <span className="hidden text-[13px] font-semibold tracking-tight text-white sm:inline">
            Zyliad
          </span>
        </Link>
      </div>

      <nav
        aria-label="Workspace views"
        className="flex min-w-0 flex-1 items-center justify-center"
      >
        <ul className="flex max-w-full items-center gap-0.5 overflow-x-auto">
          {tabs.map((tab) => {
            const current = activeTab === tab.id;
            return (
              <li key={tab.id}>
                <Link
                  href={tab.href}
                  aria-current={current ? "page" : undefined}
                  className={cn(
                    "inline-flex h-7 items-center rounded-md px-2 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-[#d1fe17] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141414]",
                    current
                      ? "font-medium text-white"
                      : "text-[#9a9a9a] hover:text-white",
                  )}
                >
                  {tab.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={onShare}
          className="hidden h-7 items-center rounded-md px-2 text-[13px] text-[#d4d4d4] outline-none hover:bg-white/[0.06] hover:text-white focus-visible:ring-2 focus-visible:ring-[#d1fe17] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141414] sm:inline-flex"
        >
          {shareCopied ? "Copied" : "Share"}
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" aria-label="More actions" className={iconButton}>
              <MoreHorizontal size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="min-w-40 border border-[#2a2a2a] bg-[#1c1c1c] text-white"
          >
            <DropdownMenuItem
              className="text-[13px] focus:bg-white/[0.08] focus:text-white"
              onClick={onShare}
            >
              {shareCopied ? "Link copied" : "Copy link"}
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="text-[13px] focus:bg-white/[0.08] focus:text-white">
              <Link href="/studio/settings">Settings</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="text-[13px] focus:bg-white/[0.08] focus:text-white">
              <Link href="/studio">Back to studio</Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Link
          href="/studio/credits"
          className="hidden h-7 items-center gap-1.5 rounded-md bg-white px-2 text-[12px] font-medium text-[#1a1a1a] outline-none hover:bg-[#f2f2f2] focus-visible:ring-2 focus-visible:ring-[#d1fe17] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141414] md:inline-flex"
        >
          <span>Upgrade</span>
          {credits !== undefined ? (
            <span className="tabular-nums text-[#5c5c5c]">{credits}</span>
          ) : null}
        </Link>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Account"
              className="grid size-7 place-items-center rounded-full bg-[#d1fe17] text-[11px] font-semibold text-[#1a1a1a] outline-none focus-visible:ring-2 focus-visible:ring-[#d1fe17] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141414]"
            >
              {workspaceInitials(displayName)}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="min-w-44 border border-[#2a2a2a] bg-[#1c1c1c] text-white"
          >
            <DropdownMenuLabel className="text-[12px] text-[#9a9a9a]">
              {email ?? displayName}
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="bg-[#2a2a2a]" />
            <DropdownMenuItem asChild className="text-[13px] focus:bg-white/[0.08] focus:text-white">
              <Link href="/studio/credits">Credits</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="text-[13px] focus:bg-white/[0.08] focus:text-white">
              <Link href="/studio/settings">Account</Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
