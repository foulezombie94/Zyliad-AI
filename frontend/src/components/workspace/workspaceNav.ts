import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  Bot,
  Box,
  Download,
  FileText,
  LayoutGrid,
  Layers,
  Scissors,
} from "lucide-react";

export const WORKSPACE_ROOT = "/studio/workspace";

export const WORKSPACE_SECTIONS = [
  "context",
  "briefs",
  "agents",
  "notebook",
  "apps",
  "edits",
  "exports",
] as const;

export type WorkspaceSection = (typeof WORKSPACE_SECTIONS)[number];

export type WorkspaceNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  match: "exact" | "prefix";
};

export type WorkspaceTabId =
  | "project"
  | "apps"
  | "edit"
  | "audio"
  | "color"
  | "preview";

export type WorkspaceTab = {
  id: WorkspaceTabId;
  label: string;
  href: string;
};

const NAV_META: Array<Omit<WorkspaceNavItem, "href"> & { section?: WorkspaceSection }> = [
  { label: "Overview", icon: Box, match: "exact" },
  { section: "context", label: "Context", icon: Layers, match: "prefix" },
  { section: "briefs", label: "Briefs", icon: FileText, match: "prefix" },
  { section: "agents", label: "Agents", icon: Bot, match: "prefix" },
  { section: "notebook", label: "Notebook", icon: BookOpen, match: "prefix" },
  { section: "apps", label: "Apps", icon: LayoutGrid, match: "prefix" },
  { section: "edits", label: "Edits", icon: Scissors, match: "prefix" },
  { section: "exports", label: "Exports", icon: Download, match: "prefix" },
];

export function isWorkspaceSection(value: string): value is WorkspaceSection {
  return (WORKSPACE_SECTIONS as readonly string[]).includes(value);
}

export function workspaceProjectIdFromPath(pathname: string): string | null {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] !== "studio" || parts[1] !== "workspace") return null;
  const maybeId = parts[2];
  if (!maybeId || isWorkspaceSection(maybeId)) return null;
  return maybeId;
}

export function workspaceSectionFromPath(pathname: string): WorkspaceSection | null {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] !== "studio" || parts[1] !== "workspace") return null;
  if (parts[2] && isWorkspaceSection(parts[2])) return parts[2];
  if (parts[3] && isWorkspaceSection(parts[3])) return parts[3];
  return null;
}

export function workspaceHref(
  projectId: string,
  section?: WorkspaceSection | null,
  query?: Record<string, string | null | undefined>,
) {
  const path = section
    ? `${WORKSPACE_ROOT}/${encodeURIComponent(projectId)}/${section}`
    : `${WORKSPACE_ROOT}/${encodeURIComponent(projectId)}`;
  if (!query) return path;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value) params.set(key, value);
  }
  const suffix = params.toString();
  return suffix ? `${path}?${suffix}` : path;
}

export function workspaceNavFor(projectId: string): WorkspaceNavItem[] {
  return NAV_META.map((item) => ({
    href: workspaceHref(projectId, item.section),
    label: item.label,
    icon: item.icon,
    match: item.match,
  }));
}

export function workspaceTabsFor(projectId: string): WorkspaceTab[] {
  return [
    { id: "project", label: "Project", href: workspaceHref(projectId) },
    { id: "apps", label: "Apps", href: workspaceHref(projectId, "apps") },
    { id: "edit", label: "Edit", href: workspaceHref(projectId, "edits") },
    { id: "audio", label: "Audio", href: workspaceHref(projectId, "edits", { view: "audio" }) },
    { id: "color", label: "Color", href: workspaceHref(projectId, "edits", { view: "color" }) },
    { id: "preview", label: "Preview", href: workspaceHref(projectId, "edits", { view: "preview" }) },
  ];
}

export function isWorkspacePath(pathname: string) {
  return pathname === WORKSPACE_ROOT || pathname.startsWith(`${WORKSPACE_ROOT}/`);
}

export function isWorkspaceNavActive(pathname: string, item: WorkspaceNavItem) {
  if (item.match === "exact") return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function workspaceTabFromSearch(view: string | null): WorkspaceTabId {
  if (
    view === "apps" ||
    view === "edit" ||
    view === "audio" ||
    view === "color" ||
    view === "preview"
  ) {
    return view;
  }
  return "project";
}

export function workspaceTabFromLocation(
  pathname: string,
  view: string | null,
): WorkspaceTabId {
  const section = workspaceSectionFromPath(pathname);
  if (section === "apps" || view === "apps") return "apps";
  if (section === "edits") {
    if (view === "audio" || view === "color" || view === "preview") return view;
    return "edit";
  }
  return workspaceTabFromSearch(view);
}

export function workspaceProjectHref(
  projectId: string,
  generationId?: string | null,
) {
  return workspaceHref(projectId, null, { generation: generationId });
}

export function workspaceInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Z";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}
