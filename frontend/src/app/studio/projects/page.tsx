"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { MoreHorizontal, Plus, Search } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { MediaVisual } from "@/components/MediaVisual";
import {
  CreateProjectDialog,
  DeleteProjectDialog,
  PROJECT_DIALOG_COPY,
  RenameProjectDialog,
} from "@/components/ProjectDialogs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api";
import { visiblePrompt } from "@/lib/themes";
import type { Project } from "@/lib/types";
import { workspaceProjectHref } from "@/components/workspace/workspaceNav";

const COPY = {
  fr: {
    title: "Projets",
    subtitle: "Retrouvez vos films, générations et montages.",
    create: "Nouveau projet",
    search: "Rechercher un projet",
    emptyTitle: "Aucun projet pour le moment",
    emptyHint: "Créez un projet pour regrouper le brief, les générations et le montage.",
    loading: "Chargement des projets…",
    error: "Impossible de charger vos projets.",
    signIn: "Connectez-vous pour voir vos projets.",
    retry: "Réessayer",
    open: "Ouvrir",
    edit: "Monter",
    rename: "Renommer",
    remove: "Supprimer",
    updated: "Mis à jour",
  },
  en: {
    title: "Projects",
    subtitle: "Find your films, generations, and edits.",
    create: "New project",
    search: "Search projects",
    emptyTitle: "No projects yet",
    emptyHint: "Create a project to keep the brief, generations, and edit together.",
    loading: "Loading projects…",
    error: "Couldn’t load your projects.",
    signIn: "Sign in to see your projects.",
    retry: "Retry",
    open: "Open",
    edit: "Edit",
    rename: "Rename",
    remove: "Delete",
    updated: "Updated",
  },
} as const;

function formatUpdated(value: string, locale: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale === "en" ? "en" : "fr", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export default function ProjectsPage() {
  const router = useRouter();
  const { locale } = useLanguage();
  const copy = COPY[locale === "en" ? "en" : "fr"];
  const dialogCopy = PROJECT_DIALOG_COPY[locale === "en" ? "en" : "fr"];
  const [projects, setProjects] = useState<Project[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState<Project | null>(null);

  const load = useCallback(() => {
    setStatus("loading");
    setLoadError(null);
    api<Project[]>("/v1/projects")
      .then((list) => {
        setProjects(Array.isArray(list) ? list : []);
        setStatus("ready");
      })
      .catch((err: Error & { status?: number }) => {
        setLoadError(err.status === 401 ? copy.signIn : copy.error);
        setStatus("error");
      });
  }, [copy.error, copy.signIn]);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return projects;
    return projects.filter((project) => project.title.toLowerCase().includes(needle));
  }, [projects, query]);

  return (
    <div className="zy-home relative min-h-full">
      <div className="relative mx-auto w-full max-w-[1160px] px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="zy-home-ink text-[28px] leading-8 font-semibold tracking-[-0.02em]">{copy.title}</h1>
            <p className="zy-home-muted mt-2 text-[14px] leading-5">{copy.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="zy-home-focus inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--home-ink)] px-3.5 text-[13px] font-medium text-[var(--home-canvas)]"
          >
            <Plus size={15} />
            {copy.create}
          </button>
        </div>

        <label className="zy-project-search mt-6">
          <Search size={15} aria-hidden="true" />
          <span className="sr-only">{copy.search}</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={copy.search}
          />
        </label>

        {status === "loading" ? <p className="zy-home-muted mt-8 text-[14px]">{copy.loading}</p> : null}
        {status === "error" ? (
          <p className="zy-home-muted mt-8 flex items-center gap-2 text-[14px]">
            {loadError ?? copy.error}
            <button type="button" onClick={load} className="zy-home-spark zy-home-focus font-medium">
              {copy.retry}
            </button>
          </p>
        ) : null}

        {status === "ready" && visible.length === 0 ? (
          <div className="zy-project-empty mt-8">
            <h2>{copy.emptyTitle}</h2>
            <p>{copy.emptyHint}</p>
            <button type="button" onClick={() => setCreating(true)} className="zy-home-focus">
              {copy.create}
            </button>
          </div>
        ) : null}

        {status === "ready" && visible.length > 0 ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((project, index) => (
              <article key={project.id} className="zy-home-panel group overflow-hidden rounded-2xl">
                <Link href={workspaceProjectHref(project.id)} className="zy-home-focus block">
                  <MediaVisual title={project.format} index={index} className="aspect-[16/9]" />
                </Link>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link href={workspaceProjectHref(project.id)} className="zy-home-focus block">
                        <h2 className="zy-home-ink truncate text-sm leading-5 font-medium">{project.title}</h2>
                      </Link>
                      <p className="zy-home-muted mt-1 text-[12px] leading-4">
                        {copy.updated} {formatUpdated(project.updated_at, locale)}
                      </p>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label={project.title}
                          className="zy-home-focus grid size-8 shrink-0 place-items-center rounded-lg text-[var(--home-muted)]"
                        >
                          <MoreHorizontal size={16} />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="zy-home-menu w-40 rounded-xl p-1">
                        <DropdownMenuItem onSelect={() => router.push(workspaceProjectHref(project.id))}>
                          {copy.open}
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => router.push(`/studio/edit?project=${project.id}`)}>
                          {copy.edit}
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setRenaming(project)}>{copy.rename}</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setDeleting(project)}>{copy.remove}</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <p className="zy-home-muted mt-2 line-clamp-2 text-[13px] leading-5">
                    {visiblePrompt(project.prompt)}
                  </p>
                </div>
              </article>
            ))}
          </div>
        ) : null}
      </div>

      <CreateProjectDialog
        open={creating}
        copy={dialogCopy}
        onClose={() => setCreating(false)}
        onCreated={(project) => {
          setProjects((current) => [project, ...current]);
          router.push(workspaceProjectHref(project.id));
        }}
      />
      <RenameProjectDialog
        project={renaming}
        copy={dialogCopy}
        onClose={() => setRenaming(null)}
        onRenamed={(project) => {
          setProjects((current) => current.map((item) => (item.id === project.id ? project : item)));
        }}
      />
      <DeleteProjectDialog
        project={deleting}
        copy={dialogCopy}
        onClose={() => setDeleting(null)}
        onDeleted={(projectId) => {
          setProjects((current) => current.filter((item) => item.id !== projectId));
        }}
      />
    </div>
  );
}
