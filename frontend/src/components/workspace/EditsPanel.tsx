"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { useWorkspaceProjectId } from "@/components/workspace/WorkspaceProjectContext";
import { workspaceHref } from "@/components/workspace/workspaceNav";
import { api } from "@/lib/api";
import { sanitizeLoadedDoc, storageKey } from "@/lib/editor/document";
import { timelineDuration } from "@/lib/editor/timeline";
import { currentUserId } from "@/lib/sessionUser";
import type { EditorDoc, Track } from "@/lib/editor/types";
import type { Generation, Project } from "@/lib/types";

const COPY = {
  fr: {
    kicker: "Zyliad",
    title: "Montages",
    subtitle: "Timelines et projets prêts à ouvrir dans l’éditeur Zyliad.",
    create: "Nouveau montage",
    loading: "Chargement des montages…",
    error: "Impossible de charger les projets.",
    signIn: "Connectez-vous pour voir vos montages.",
    retry: "Réessayer",
    emptyTitle: "Aucun montage pour le moment",
    emptyHint: "Créez un projet, puis ouvrez-le dans l’éditeur.",
    open: "Ouvrir l’éditeur",
    audio: "Audio",
    color: "Couleur",
    preview: "Aperçu",
    clips: "plans",
    tracks: "pistes",
    duration: "Durée",
    updated: "Mis à jour",
    noTimeline: "Pas encore de timeline enregistrée",
    status: {
      draft: "Brouillon",
      generating: "Génération",
      ready: "Prêt",
      failed: "Échec",
    },
  },
  en: {
    kicker: "Zyliad",
    title: "Edits",
    subtitle: "Timelines and projects ready to open in the Zyliad editor.",
    create: "New edit",
    loading: "Loading edits…",
    error: "Couldn’t load projects.",
    signIn: "Sign in to see your edits.",
    retry: "Retry",
    emptyTitle: "No edits yet",
    emptyHint: "Create a project, then open it in the editor.",
    open: "Open editor",
    audio: "Audio",
    color: "Color",
    preview: "Preview",
    clips: "clips",
    tracks: "tracks",
    duration: "Duration",
    updated: "Updated",
    noTimeline: "No saved timeline yet",
    status: {
      draft: "Draft",
      generating: "Generating",
      ready: "Ready",
      failed: "Failed",
    },
  },
} as const;

type TimelineSummary = {
  clipCount: number;
  trackCount: number;
  duration: number;
  tracks: Array<{ id: string; name: string; clips: number; kind: Track["kind"] }>;
};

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

function formatDuration(seconds: number) {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = Math.round(safe - minutes * 60);
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

function summarizeDoc(doc: EditorDoc): TimelineSummary {
  const tracks = (doc.tracks ?? []).map((track) => ({
    id: track.id,
    name: track.name,
    clips: track.clips?.length ?? 0,
    kind: track.kind,
  }));
  return {
    clipCount: tracks.reduce((sum, track) => sum + track.clips, 0),
    trackCount: tracks.filter((track) => track.clips > 0).length,
    duration: timelineDuration(doc),
    tracks,
  };
}

const TRACK_COLOR: Record<Track["kind"], string> = {
  video: "#d1fe17",
  image: "#9ce6f3",
  voice: "#f5c16c",
  music: "#c4a5ff",
  subtitle: "#ffffff",
};

export function EditsPanel() {
  const { locale } = useLanguage();
  const copy = COPY[locale === "en" ? "en" : "fr"];
  const projectId = useWorkspaceProjectId();
  const [projects, setProjects] = useState<Project[]>([]);
  const [summaries, setSummaries] = useState<Record<string, TimelineSummary>>({});
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(() => {
    api<Project[]>("/v1/projects")
      .then(async (list) => {
        const next = (Array.isArray(list) ? list : []).filter((project) =>
          projectId ? project.id === projectId : true,
        );
        setProjects(next);
        const userId = await currentUserId();
        const entries = await Promise.all(
          next.map(async (project) => {
            try {
              const localRaw = userId ? window.localStorage.getItem(storageKey(userId, project.id)) : null;
              if (localRaw) {
                return [project.id, summarizeDoc(sanitizeLoadedDoc(JSON.parse(localRaw) as EditorDoc))] as const;
              }
            } catch {
              // Local draft is optional.
            }
            try {
              const remote = await api<EditorDoc>(`/v1/editor/docs/${project.id}`);
              if (remote?.tracks) {
                return [project.id, summarizeDoc(sanitizeLoadedDoc(remote))] as const;
              }
            } catch {
              // Saved timeline is optional.
            }
            try {
              const generations = await api<Generation[]>(`/v1/projects/${project.id}/generations`);
              const current = generations.find((item) => item.status === "completed") ?? generations[0] ?? null;
              const shots = current?.storyboard?.shots ?? [];
              if (shots.length === 0) return null;
              const fallback: TimelineSummary = {
                clipCount: shots.length,
                trackCount: 1,
                duration: project.duration_seconds,
                tracks: [
                  {
                    id: "video",
                    name: locale === "en" ? "Video" : "Vidéo",
                    clips: shots.length,
                    kind: "video",
                  },
                ],
              };
              return [project.id, fallback] as const;
            } catch {
              return null;
            }
          }),
        );
        const mapped: Record<string, TimelineSummary> = {};
        for (const entry of entries) {
          if (entry) mapped[entry[0]] = entry[1];
        }
        setSummaries(mapped);
        setLoadError(null);
        setStatus("ready");
      })
      .catch((err: Error & { status?: number }) => {
        setLoadError(err.status === 401 ? copy.signIn : copy.error);
        setStatus("error");
      });
  }, [copy.error, copy.signIn, locale, projectId]);

  useEffect(() => {
    load();
  }, [load]);

  function retry() {
    setStatus("loading");
    setLoadError(null);
    load();
  }

  const ordered = useMemo(
    () => [...projects].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)),
    [projects],
  );

  return (
    <div className="min-h-full bg-[#141414] text-white">
      <div className="mx-auto w-full max-w-[1080px] px-5 py-8 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium tracking-[0.16em] text-[#d1fe17] uppercase">{copy.kicker}</p>
            <h1 className="mt-2 text-[28px] leading-8 font-semibold tracking-[-0.03em]">{copy.title}</h1>
            <p className="mt-2 max-w-2xl text-[14px] leading-5 text-[#9a9a9a]">{copy.subtitle}</p>
          </div>
          <Link
            href="/studio/edit?blank=1"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#d1fe17] px-3.5 text-[13px] font-medium text-[#1a1a1a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d1fe17]"
          >
            <Plus size={15} aria-hidden="true" />
            {copy.create}
          </Link>
        </div>

        {status === "loading" ? <p className="mt-8 text-[14px] text-[#9a9a9a]">{copy.loading}</p> : null}
        {status === "error" ? (
          <p className="mt-8 flex items-center gap-2 text-[14px] text-[#9a9a9a]">
            {loadError ?? copy.error}
            <button type="button" onClick={retry} className="font-medium text-[#d1fe17]">
              {copy.retry}
            </button>
          </p>
        ) : null}

        {status === "ready" && ordered.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-white/[0.08] bg-[#1b1b1b] p-6">
            <h2 className="text-[16px] font-medium">{copy.emptyTitle}</h2>
            <p className="mt-1 text-[13px] text-[#9a9a9a]">{copy.emptyHint}</p>
          </div>
        ) : null}

        {status === "ready" && ordered.length > 0 ? (
          <ul className="mt-8 space-y-3">
            {ordered.map((project) => {
              const summary = summaries[project.id];
              const duration = summary?.duration || project.duration_seconds;
              const maxClips = Math.max(1, ...(summary?.tracks.map((track) => track.clips) ?? [1]));
              return (
                <li key={project.id} className="rounded-2xl border border-white/[0.08] bg-[#1b1b1b] p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="truncate text-[16px] leading-6 font-medium">{project.title}</h2>
                      <p className="mt-1 text-[12px] text-[#8a8a8a]">
                        {copy.status[project.status]} · {project.format} · {copy.updated}{" "}
                        {formatUpdated(project.updated_at, locale)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`/studio/edit?project=${encodeURIComponent(project.id)}`}
                        className="inline-flex h-9 items-center rounded-lg bg-white px-3 text-[12px] font-medium text-[#141414] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d1fe17]"
                      >
                        {copy.open}
                      </Link>
                      <Link
                        href={workspaceHref(project.id, "edits", { view: "audio" })}
                        className="inline-flex h-9 items-center rounded-lg border border-white/[0.1] px-3 text-[12px] text-[#d0d0d0] hover:bg-white/[0.04]"
                      >
                        {copy.audio}
                      </Link>
                      <Link
                        href={workspaceHref(project.id, "edits", { view: "color" })}
                        className="inline-flex h-9 items-center rounded-lg border border-white/[0.1] px-3 text-[12px] text-[#d0d0d0] hover:bg-white/[0.04]"
                      >
                        {copy.color}
                      </Link>
                      <Link
                        href={workspaceHref(project.id, "edits", { view: "preview" })}
                        className="inline-flex h-9 items-center rounded-lg border border-white/[0.1] px-3 text-[12px] text-[#d0d0d0] hover:bg-white/[0.04]"
                      >
                        {copy.preview}
                      </Link>
                    </div>
                  </div>

                  <div className="mt-4 rounded-xl bg-[#101010] p-3">
                    {summary && summary.clipCount > 0 ? (
                      <>
                        <div className="space-y-1.5">
                          {summary.tracks.map((track) => (
                            <div key={track.id} className="flex items-center gap-2">
                              <span className="w-16 shrink-0 truncate text-[10px] tracking-wide text-[#7a7a7a] uppercase">
                                {track.name}
                              </span>
                              <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${Math.max(track.clips ? 12 : 0, (track.clips / maxClips) * 100)}%`,
                                    background: TRACK_COLOR[track.kind],
                                    opacity: track.clips ? 0.9 : 0.2,
                                  }}
                                />
                              </div>
                              <span className="w-6 text-right text-[10px] text-[#8a8a8a]">{track.clips}</span>
                            </div>
                          ))}
                        </div>
                        <p className="mt-3 text-[12px] text-[#9a9a9a]">
                          {summary.clipCount} {copy.clips} · {summary.trackCount} {copy.tracks} · {copy.duration}{" "}
                          {formatDuration(duration)}
                        </p>
                      </>
                    ) : (
                      <p className="text-[12px] text-[#8a8a8a]">
                        {copy.noTimeline} · {copy.duration} {formatDuration(project.duration_seconds)}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
