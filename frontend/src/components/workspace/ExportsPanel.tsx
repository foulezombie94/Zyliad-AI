"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { workspaceProjectHref } from "@/components/workspace/workspaceNav";
import { useWorkspaceProjectId } from "@/components/workspace/WorkspaceProjectContext";
import { api, mediaUrl } from "@/lib/api";
import { defaultClip, emptyDoc, uid } from "@/lib/editor/defaults";
import { sanitizeLoadedDoc, storageKey } from "@/lib/editor/document";
import { editorSignedUrl } from "@/lib/editor/api";
import { toExportTimeline } from "@/lib/editor/exportPayload";
import { currentUserId } from "@/lib/sessionUser";
import type { EditorDoc, ExportJob } from "@/lib/editor/types";
import type { Asset, Generation, Project } from "@/lib/types";

const JOBS_KEY = "zyliad-workspace-export-jobs";
const EXPORT_ACTIVE = ["queued", "running", "cancel_requested"];

const COPY = {
  fr: {
    kicker: "Zyliad",
    title: "Exports",
    subtitle: "Exportez un projet en vidéo, suivez les jobs et téléchargez les films prêts.",
    loading: "Chargement des exports…",
    error: "Impossible de charger les projets.",
    signIn: "Connectez-vous pour exporter.",
    retry: "Réessayer",
    empty: "Aucun projet à exporter.",
    exportVideo: "Exporter la vidéo",
    exporting: "Export…",
    download: "Télécharger",
    openEditor: "Ouvrir l’éditeur",
    openProject: "Ouvrir le projet",
    jobs: "Jobs d’export",
    noJobs: "Aucun job d’export pour le moment.",
    nle: "Les exports Premiere, DaVinci Resolve et Final Cut ne sont pas exposés par l’API actuelle. Ouvrez l’éditeur pour exporter la timeline en vidéo.",
    needTimeline: "Ajoutez des plans dans l’éditeur avant d’exporter, ou téléchargez le film déjà généré.",
    fallbackDownload: "L’export timeline n’a pas démarré. Le film prêt a été téléchargé.",
    ready: "Prêt",
    failed: "Échec",
    cancel: "Annuler",
    status: {
      draft: "Brouillon",
      generating: "Génération",
      ready: "Prêt",
      failed: "Échec",
    },
  },
  en: {
    kicker: "Zyliad",
    title: "Exports",
    subtitle: "Export a project as video, follow jobs, and download ready films.",
    loading: "Loading exports…",
    error: "Couldn’t load projects.",
    signIn: "Sign in to export.",
    retry: "Retry",
    empty: "No projects to export.",
    exportVideo: "Export video",
    exporting: "Exporting…",
    download: "Download",
    openEditor: "Open editor",
    openProject: "Open project",
    jobs: "Export jobs",
    noJobs: "No export jobs yet.",
    nle: "Premiere, DaVinci Resolve, and Final Cut exports are not exposed by the current API. Open the editor to export the timeline as video.",
    needTimeline: "Add clips in the editor before exporting, or download the generated film.",
    fallbackDownload: "The timeline export did not start. The ready film was downloaded.",
    ready: "Ready",
    failed: "Failed",
    cancel: "Cancel",
    status: {
      draft: "Draft",
      generating: "Generating",
      ready: "Ready",
      failed: "Failed",
    },
  },
} as const;

type StoredJob = {
  job_id: string;
  project_id: string | null;
  title: string;
  status: string;
  progress: number;
  created_at: string;
};

function readJobs(): StoredJob[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(JOBS_KEY);
    const parsed = raw ? (JSON.parse(raw) as StoredJob[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJobs(jobs: StoredJob[]) {
  try {
    window.localStorage.setItem(JOBS_KEY, JSON.stringify(jobs.slice(0, 40)));
  } catch {
    return;
  }
}

async function loadProjectDoc(projectId: string): Promise<EditorDoc | null> {
  try {
    const userId = await currentUserId();
    const localRaw = userId ? window.localStorage.getItem(storageKey(userId, projectId)) : null;
    if (localRaw) return sanitizeLoadedDoc(JSON.parse(localRaw) as EditorDoc);
  } catch {
    // Local draft is optional.
  }
  try {
    const remote = await api<EditorDoc>(`/v1/editor/docs/${projectId}`);
    if (remote?.tracks) return sanitizeLoadedDoc(remote);
  } catch {
    return null;
  }
  return null;
}

async function docFromGeneration(project: Project, isEn: boolean): Promise<EditorDoc | null> {
  const generations = await api<Generation[]>(`/v1/projects/${project.id}/generations`);
  const ready = generations.find((item) => item.status === "completed") ?? null;
  if (!ready) return null;
  const assets = await api<Asset[]>(`/v1/generations/${ready.id}/assets`);
  const doc = emptyDoc(isEn);
  doc.title = project.title;
  doc.projectId = project.id;
  doc.generationId = ready.id;
  doc.ratio = project.format === "horizontal" ? "16:9" : project.format === "square" ? "1:1" : "9:16";
  let cursor = 0;
  for (const shot of ready.storyboard?.shots ?? []) {
    const video = assets.find((asset) => asset.kind === "video" && asset.shot_id === shot.id);
    if (!video) continue;
    const mediaId = uid("asset");
    const duration = Math.max(0.4, shot.duration_seconds);
    doc.assets.push({
      id: mediaId,
      kind: "video",
      role: "media",
      name: `${isEn ? "Shot" : "Plan"} ${shot.index}`,
      url: "",
      duration,
      mime: video.mime_type ?? "video/mp4",
      assetId: video.id,
    });
    doc.tracks = doc.tracks.map((track) =>
      track.kind === "video"
        ? {
            ...track,
            clips: [
              ...track.clips,
              defaultClip({
                assetId: mediaId,
                start: cursor,
                inPoint: 0,
                outPoint: duration,
                volume: 0,
              }),
            ],
          }
        : track,
    );
    const voice = assets.find((asset) => asset.kind === "audio" && asset.shot_id === shot.id);
    if (voice) {
      const voiceId = uid("asset");
      doc.assets.push({
        id: voiceId,
        kind: "audio",
        role: "voice",
        name: `${isEn ? "Voice" : "Voix"} ${shot.index}`,
        url: "",
        duration,
        mime: voice.mime_type ?? "audio/wav",
        assetId: voice.id,
      });
      doc.tracks = doc.tracks.map((track) =>
        track.kind === "voice"
          ? {
              ...track,
              clips: [...track.clips, defaultClip({ assetId: voiceId, start: cursor, outPoint: duration })],
            }
          : track,
      );
    }
    cursor += duration;
  }
  return doc.tracks.some((track) => track.clips.length > 0) ? doc : null;
}

async function downloadUrl(url: string, filename: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
}

export function ExportsPanel() {
  const { locale } = useLanguage();
  const copy = COPY[locale === "en" ? "en" : "fr"];
  const projectId = useWorkspaceProjectId();
  const [projects, setProjects] = useState<Project[]>([]);
  const [jobs, setJobs] = useState<StoredJob[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const persistJobs = useCallback((next: StoredJob[]) => {
    setJobs(next);
    writeJobs(next);
  }, []);

  const load = useCallback(() => {
    api<Project[]>("/v1/projects")
      .then((list) => {
        const next = Array.isArray(list) ? list : [];
        setProjects(projectId ? next.filter((project) => project.id === projectId) : next);
        setJobs(readJobs());
        setLoadError(null);
        setStatus("ready");
      })
      .catch((err: Error & { status?: number }) => {
        setLoadError(err.status === 401 ? copy.signIn : copy.error);
        setStatus("error");
      });
  }, [copy.error, copy.signIn, projectId]);

  useEffect(() => {
    load();
  }, [load]);

  function retry() {
    setStatus("loading");
    setLoadError(null);
    load();
  }

  useEffect(() => {
    const active = jobs.filter((job) => EXPORT_ACTIVE.includes(job.status));
    if (active.length === 0) return;
    const timer = window.setInterval(() => {
      void Promise.all(
        active.map(async (job) => {
          try {
            return await api<ExportJob>(`/v1/editor/exports/${job.job_id}`);
          } catch {
            return null;
          }
        }),
      ).then((results) => {
        setJobs((current) => {
          const next = current.map((job) => {
            const match = results.find((item) => item?.job_id === job.job_id);
            if (!match) return job;
            return { ...job, status: match.status, progress: match.progress ?? job.progress };
          });
          writeJobs(next);
          return next;
        });
      });
    }, 1500);
    return () => window.clearInterval(timer);
  }, [jobs]);

  const ordered = useMemo(
    () => [...projects].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)),
    [projects],
  );

  async function downloadReady(project: Project) {
    setBusyId(project.id);
    setNotice(null);
    try {
      const generations = await api<Generation[]>(`/v1/projects/${project.id}/generations`);
      const ready = generations.find((item) => item.status === "completed" && item.output_asset_id);
      if (!ready?.output_asset_id) {
        setNotice(copy.needTimeline);
        return;
      }
      const url = await mediaUrl(ready.output_asset_id);
      await downloadUrl(url, `${project.title || "zyliad"}.mp4`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : copy.error);
    } finally {
      setBusyId(null);
    }
  }

  async function startExport(project: Project) {
    setBusyId(project.id);
    setNotice(null);
    try {
      const saved = await loadProjectDoc(project.id);
      const doc =
        saved && saved.tracks.some((track) => track.clips.length > 0)
          ? saved
          : await docFromGeneration(project, locale === "en");
      if (!doc || !doc.tracks.some((track) => track.clips.length > 0)) {
        setNotice(copy.needTimeline);
        return;
      }
      const started = await api<{ job_id: string; status: string }>("/v1/editor/exports", {
        method: "POST",
        body: JSON.stringify({
          generation_id: doc.generationId,
          project_id: doc.projectId ?? project.id,
          timeline: toExportTimeline(doc),
        }),
      });
      const next: StoredJob = {
        job_id: started.job_id,
        project_id: project.id,
        title: project.title,
        status: started.status,
        progress: 0,
        created_at: new Date().toISOString(),
      };
      persistJobs([next, ...readJobs().filter((job) => job.job_id !== next.job_id)]);
    } catch (err) {
      try {
        await downloadReady(project);
        setNotice(copy.fallbackDownload);
      } catch {
        setNotice(err instanceof Error ? err.message : copy.error);
      }
    } finally {
      setBusyId(null);
    }
  }

  async function downloadJob(job: StoredJob) {
    setBusyId(job.job_id);
    setNotice(null);
    try {
      const url = await editorSignedUrl(`/v1/editor/exports/${job.job_id}/url`, `/v1/editor/exports/${job.job_id}/file`);
      await downloadUrl(url, `${job.title || "zyliad-export"}.mp4`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : copy.error);
    } finally {
      setBusyId(null);
    }
  }

  async function cancelJob(job: StoredJob) {
    try {
      const result = await api<{ status: string }>(`/v1/editor/exports/${job.job_id}/cancel`, { method: "POST" });
      persistJobs(jobs.map((item) => (item.job_id === job.job_id ? { ...item, status: result.status } : item)));
    } catch (err) {
      setNotice(err instanceof Error ? err.message : copy.error);
    }
  }

  return (
    <div className="min-h-full bg-[#141414] text-white">
      <div className="mx-auto w-full max-w-[1080px] px-5 py-8 sm:px-8">
        <p className="text-[11px] font-medium tracking-[0.16em] text-[#d1fe17] uppercase">{copy.kicker}</p>
        <h1 className="mt-2 text-[28px] leading-8 font-semibold tracking-[-0.03em]">{copy.title}</h1>
        <p className="mt-2 max-w-2xl text-[14px] leading-5 text-[#9a9a9a]">{copy.subtitle}</p>
        <p className="mt-3 max-w-3xl text-[12px] leading-5 text-[#7d7d7d]">{copy.nle}</p>

        {notice ? <p className="mt-4 text-[13px] text-[#f5c16c]">{notice}</p> : null}

        {status === "loading" ? <p className="mt-8 text-[14px] text-[#9a9a9a]">{copy.loading}</p> : null}
        {status === "error" ? (
          <p className="mt-8 flex items-center gap-2 text-[14px] text-[#9a9a9a]">
            {loadError ?? copy.error}
            <button type="button" onClick={retry} className="font-medium text-[#d1fe17]">
              {copy.retry}
            </button>
          </p>
        ) : null}

        {status === "ready" ? (
          <>
            <section className="mt-8">
              <h2 className="text-[15px] font-medium">{copy.jobs}</h2>
              {jobs.length === 0 ? <p className="mt-2 text-[13px] text-[#8a8a8a]">{copy.noJobs}</p> : null}
              <ul className="mt-3 space-y-2">
                {jobs.map((job) => (
                  <li
                    key={job.job_id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#1b1b1b] px-4 py-3"
                  >
                    <div>
                      <p className="text-[13px] font-medium">{job.title}</p>
                      <p className="text-[12px] text-[#8a8a8a]">
                        {job.status} · {Math.round(job.progress || 0)}%
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {EXPORT_ACTIVE.includes(job.status) ? (
                        <button
                          type="button"
                          onClick={() => void cancelJob(job)}
                          className="h-8 rounded-lg border border-white/[0.1] px-3 text-[12px]"
                        >
                          {copy.cancel}
                        </button>
                      ) : null}
                      {job.status === "completed" ? (
                        <button
                          type="button"
                          onClick={() => void downloadJob(job)}
                          disabled={busyId === job.job_id}
                          className="h-8 rounded-lg bg-white px-3 text-[12px] font-medium text-[#141414]"
                        >
                          {copy.download}
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="mt-8">
              {ordered.length === 0 ? <p className="text-[13px] text-[#8a8a8a]">{copy.empty}</p> : null}
              <ul className="space-y-3">
                {ordered.map((project) => (
                  <li key={project.id} className="rounded-2xl border border-white/[0.08] bg-[#1b1b1b] p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="text-[16px] font-medium">{project.title}</h2>
                        <p className="mt-1 text-[12px] text-[#8a8a8a]">
                          {copy.status[project.status]} · {project.format} · {project.duration_seconds}s
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void startExport(project)}
                          disabled={busyId === project.id}
                          className="h-9 rounded-lg bg-[#d1fe17] px-3 text-[12px] font-medium text-[#1a1a1a] disabled:opacity-60"
                        >
                          {busyId === project.id ? copy.exporting : copy.exportVideo}
                        </button>
                        {project.status === "ready" ? (
                          <button
                            type="button"
                            onClick={() => void downloadReady(project)}
                            disabled={busyId === project.id}
                            className="h-9 rounded-lg border border-white/[0.1] px-3 text-[12px]"
                          >
                            {copy.download}
                          </button>
                        ) : null}
                        <Link
                          href={`/studio/edit?project=${encodeURIComponent(project.id)}`}
                          className="inline-flex h-9 items-center rounded-lg border border-white/[0.1] px-3 text-[12px]"
                        >
                          {copy.openEditor}
                        </Link>
                        <Link
                          href={workspaceProjectHref(project.id)}
                          className="inline-flex h-9 items-center rounded-lg px-3 text-[12px] text-[#9a9a9a]"
                        >
                          {copy.openProject}
                        </Link>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}
