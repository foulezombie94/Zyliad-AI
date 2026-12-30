"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { useWorkspaceProjectId } from "@/components/workspace/WorkspaceProjectContext";
import { MediaVisual } from "@/components/MediaVisual";
import { GenerateMoreBar } from "@/components/workspace/GenerateMoreBar";
import {
  defaultWorkspaceOutline,
  ensureWorkspaceStore,
  readWorkspaceOutline,
  subscribeWorkspaceStore,
  type WorkspaceOutlineItem,
} from "@/components/workspace/workspaceStore";
import { api, mediaUrl } from "@/lib/api";
import type { Generation, Project } from "@/lib/types";

type WorkspaceView = "project" | "apps" | "edit" | "audio" | "color" | "preview";

const MODE_VIEWS: WorkspaceView[] = ["edit", "audio", "color", "preview"];

const COPY = {
  fr: {
    timeline: "Timeline",
    untitled: "Nouveau film",
    empty: "Aucun film pour le moment. Générez-en un pour remplir le canevas.",
    loading: "Chargement du projet…",
    error: "Impossible de charger vos projets.",
    retry: "Réessayer",
    openTimeline: "Ouvrir la timeline",
    appsTitle: "Apps Zyliad",
    appsLead: "Ouvrez un atelier Zyliad depuis ce canevas.",
    apps: [
      { href: "/studio/create", title: "Créer", body: "Générer un film à partir d’un prompt." },
      { href: "/studio/edit", title: "Montage", body: "Couper, assembler et exporter la timeline." },
      { href: "/studio/series", title: "Séries", body: "Construire une série et ses épisodes." },
      { href: "/studio/characters", title: "Personnages", body: "Créer et réutiliser des personnages." },
      { href: "/studio/video", title: "Vidéo", body: "Lancer une génération vidéo." },
      { href: "/studio/projects", title: "Projets", body: "Retrouver vos films et montages." },
    ],
    modes: {
      edit: {
        title: "Montage",
        body: "Affinez les coupes, le rythme et les sous-titres dans l’éditeur Zyliad.",
      },
      audio: {
        title: "Audio",
        body: "Réglez voix, musique et niveaux dans l’éditeur Zyliad.",
      },
      color: {
        title: "Couleur",
        body: "Étalonnez l’image et l’ambiance dans l’éditeur Zyliad.",
      },
      preview: {
        title: "Aperçu",
        body: "Relisez le film avant l’export dans l’éditeur Zyliad.",
      },
    },
    openEditor: "Ouvrir l’éditeur",
  },
  en: {
    timeline: "Timeline",
    untitled: "Untitled film",
    empty: "No film yet. Generate one to fill the canvas.",
    loading: "Loading project…",
    error: "Couldn’t load your projects.",
    retry: "Retry",
    openTimeline: "Open timeline",
    appsTitle: "Zyliad apps",
    appsLead: "Open a Zyliad studio from this canvas.",
    apps: [
      { href: "/studio/create", title: "Create", body: "Generate a film from a prompt." },
      { href: "/studio/edit", title: "Edit", body: "Cut, assemble, and export the timeline." },
      { href: "/studio/series", title: "Series", body: "Build a series and its episodes." },
      { href: "/studio/characters", title: "Characters", body: "Create and reuse characters." },
      { href: "/studio/video", title: "Video", body: "Start a video generation." },
      { href: "/studio/projects", title: "Projects", body: "Find your films and edits." },
    ],
    modes: {
      edit: {
        title: "Edit",
        body: "Fine-tune cuts, pacing, and captions in the Zyliad editor.",
      },
      audio: {
        title: "Audio",
        body: "Balance voice, music, and levels in the Zyliad editor.",
      },
      color: {
        title: "Color",
        body: "Grade picture and atmosphere in the Zyliad editor.",
      },
      preview: {
        title: "Preview",
        body: "Watch the cut before export in the Zyliad editor.",
      },
    },
    openEditor: "Open editor",
  },
} as const;

function parseView(value: string | null): WorkspaceView {
  if (value === "apps" || value === "edit" || value === "audio" || value === "color" || value === "preview") {
    return value;
  }
  return "project";
}

function latestProject(projects: Project[]) {
  return [...projects].sort((a, b) => {
    const aTime = Date.parse(a.updated_at || a.created_at) || 0;
    const bTime = Date.parse(b.updated_at || b.created_at) || 0;
    return bTime - aTime;
  })[0] ?? null;
}

function formatDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${rest.toString().padStart(2, "0")}`;
}

function editorHref(projectId?: string | null) {
  return projectId ? `/studio/edit?project=${encodeURIComponent(projectId)}` : "/studio/edit";
}

const SERVER_OUTLINE = defaultWorkspaceOutline();
let outlineSnapshot: WorkspaceOutlineItem[] = SERVER_OUTLINE;
let outlineProjectId = "";

function getOutlineSnapshot() {
  return outlineSnapshot;
}

function getServerOutlineSnapshot() {
  return SERVER_OUTLINE;
}

function subscribeOutline(listener: () => void) {
  return subscribeWorkspaceStore(() => {
    outlineSnapshot = readWorkspaceOutline(outlineProjectId);
    listener();
  });
}

export function WorkspaceOverview() {
  const searchParams = useSearchParams();
  const { locale } = useLanguage();
  const copy = COPY[locale === "en" ? "en" : "fr"];
  const view = parseView(searchParams.get("view"));
  const requestedProjectId = useWorkspaceProjectId() ?? searchParams.get("project");

  const [projects, setProjects] = useState<Project[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [generation, setGeneration] = useState<Generation | null>(null);
  const [thumbSrc, setThumbSrc] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const outline = useSyncExternalStore(
    subscribeOutline,
    getOutlineSnapshot,
    getServerOutlineSnapshot,
  );
  const [outlineTick, setOutlineTick] = useState(0);

  useEffect(() => {
    outlineProjectId = requestedProjectId ?? "";
    ensureWorkspaceStore(requestedProjectId);
    outlineSnapshot = readWorkspaceOutline(requestedProjectId);
    setOutlineTick((value) => value + 1);
  }, [requestedProjectId]);

  const project = useMemo(() => {
    if (requestedProjectId) {
      return projects.find((item) => item.id === requestedProjectId) ?? latestProject(projects);
    }
    return latestProject(projects);
  }, [projects, requestedProjectId]);
  const timelineTitle = project?.title?.trim() || copy.timeline;
  const durationLabel = project ? formatDuration(project.duration_seconds) : "";
  const timelineHref = editorHref(project?.id);

  const retryProjects = useCallback(() => {
    setStatus("loading");
    setReloadKey((value) => value + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    api<Project[]>("/v1/projects")
      .then((list) => {
        if (cancelled) return;
        setProjects(Array.isArray(list) ? list : []);
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    if (!project) return;

    let cancelled = false;
    api<Generation[]>(`/v1/projects/${project.id}/generations`)
      .then((list) => {
        if (cancelled) return;
        const next = Array.isArray(list) ? list[0] ?? null : null;
        setGeneration(next);
        if (!next?.output_asset_id) {
          setThumbSrc(null);
          return;
        }
        return mediaUrl(next.output_asset_id)
          .then((url) => {
            if (!cancelled) setThumbSrc(url);
          })
          .catch(() => {
            if (!cancelled) setThumbSrc(null);
          });
      })
      .catch(() => {
        if (!cancelled) {
          setGeneration(null);
          setThumbSrc(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [project]);

  const outlineLabel =
    outlineTick >= 0
      ? outline.find((item) => item.kind === "timeline")?.title || copy.timeline
      : copy.timeline;

  return (
    <div className="relative isolate h-full min-h-full w-full overflow-hidden bg-[#141414] text-white">
      {view === "project" ? (
        <div className="px-7 pt-6 pb-28">
          <Link
            href={timelineHref}
            aria-label={`${copy.openTimeline}: ${timelineTitle}`}
            className="group inline-flex w-[135px] flex-col rounded-[16px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/70"
          >
            <div className="relative h-[240px] w-[135px] overflow-hidden rounded-[14px] bg-[#1c1c1c] ring-1 ring-white/8 transition-transform duration-150 group-hover:scale-[1.015]">
              {project && thumbSrc ? (
                <video
                  src={thumbSrc}
                  muted
                  playsInline
                  preload="metadata"
                  className="h-full w-full object-cover"
                  onLoadedMetadata={(event) => {
                    const video = event.currentTarget;
                    if (video.duration > 0.12) video.currentTime = 0.12;
                  }}
                />
              ) : (
                <MediaVisual
                  title={project?.title || copy.untitled}
                  index={0}
                  hideTitle
                  className="h-full w-full"
                />
              )}
              {durationLabel ? (
                <span className="absolute top-2 left-2 rounded-md bg-black/55 px-1.5 py-0.5 text-[13px] leading-4 text-white/90">
                  {durationLabel}
                </span>
              ) : null}
            </div>
            <p className="mt-2 truncate text-[13px] leading-4 text-white/80">{timelineTitle}</p>
            <p className="mt-0.5 truncate text-[13px] leading-4 text-white/45">{outlineLabel}</p>
          </Link>

          {status === "loading" ? (
            <p className="mt-6 text-[13px] text-white/45">{copy.loading}</p>
          ) : null}
          {status === "error" ? (
            <div className="mt-6 flex items-center gap-3 text-[13px] text-white/60">
              <p>{copy.error}</p>
              <button
                type="button"
                onClick={retryProjects}
                className="rounded-full border border-white/15 px-3 py-1 text-white/85 hover:bg-white/10"
              >
                {copy.retry}
              </button>
            </div>
          ) : null}
          {status === "ready" && !project ? (
            <p className="mt-6 max-w-sm text-[13px] leading-5 text-white/45">{copy.empty}</p>
          ) : null}
          {project && (generation?.status === "running" || project.status === "generating") ? (
            <p className="mt-3 text-[13px] text-white/50">
              {locale === "en" ? "Generation in progress…" : "Génération en cours…"}
            </p>
          ) : null}
        </div>
      ) : null}

      {view === "apps" ? (
        <div className="px-7 pt-8 pb-28">
          <h1 className="text-[20px] leading-7 font-semibold tracking-[-0.02em]">{copy.appsTitle}</h1>
          <p className="mt-2 max-w-md text-[14px] leading-5 text-white/55">{copy.appsLead}</p>
          <div className="mt-6 grid max-w-3xl gap-3 sm:grid-cols-2">
            {copy.apps.map((app) => (
              <Link
                key={app.href}
                href={app.href}
                className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-4 transition-colors duration-150 hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
              >
                <p className="text-[15px] font-medium">{app.title}</p>
                <p className="mt-1 text-[13px] leading-5 text-white/50">{app.body}</p>
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      {MODE_VIEWS.includes(view) ? (
        <div className="flex h-full min-h-full items-center justify-center px-6 pb-28">
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#1b1b1b] px-6 py-7 text-center">
            <h1 className="text-[22px] leading-7 font-semibold tracking-[-0.02em]">
              {copy.modes[view as keyof typeof copy.modes].title}
            </h1>
            <p className="mt-3 text-[14px] leading-6 text-white/60">
              {copy.modes[view as keyof typeof copy.modes].body}
            </p>
            <Link
              href={editorHref(project?.id)}
              className="mt-6 inline-flex h-10 items-center rounded-full px-4 text-[14px] font-medium hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              style={{ backgroundColor: "#ffffff", color: "#141414" }}
            >
              {copy.openEditor}
            </Link>
          </div>
        </div>
      ) : null}

      <GenerateMoreBar locale={locale} projectId={project?.id} />
    </div>
  );
}
