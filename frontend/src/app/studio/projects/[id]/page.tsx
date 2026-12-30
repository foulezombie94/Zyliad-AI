"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import {
  DeleteProjectDialog,
  PROJECT_DIALOG_COPY,
  RenameProjectDialog,
} from "@/components/ProjectDialogs";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { api, mediaUrl, resolveApiUrl } from "@/lib/api";
import { visiblePrompt } from "@/lib/themes";
import type { Generation, ProgressEvent, Project } from "@/lib/types";

export default function ProjectPage() {
  const { t } = useLanguage();
  return (
    <Suspense
      fallback={<div className="p-8 text-sm text-[#6b6c66]">{t.loadingProject}</div>}
    >
      <ProjectView />
    </Suspense>
  );
}

function ProjectView() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const search = useSearchParams();
  const { locale, t } = useLanguage();
  const dialogCopy = PROJECT_DIALOG_COPY[locale === "en" ? "en" : "fr"];
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [project, setProject] = useState<Project | null>(null);
  const [generation, setGeneration] = useState<Generation | null>(null);
  const [progress, setProgress] = useState<ProgressEvent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [busyShot, setBusyShot] = useState<string | null>(null);

  const generationId = search.get("generation") ?? generation?.id;

  useEffect(() => {
    api<Project>(`/v1/projects/${params.id}`)
      .then(setProject)
      .catch((err: Error) => setError(err.message));
    api<Generation[]>(`/v1/projects/${params.id}/generations`)
      .then((list) => setGeneration(list[0] ?? null))
      .catch(() => undefined);
  }, [params.id]);

  useEffect(() => {
    if (!generationId) return;
    let source: EventSource | null = null;
    let cancelled = false;
    let poll: number | undefined;
    let reconnectTimer: number | undefined;
    let reconnectAttempt = 0;
    const terminalStatuses = ["completed", "failed", "cancelled"];

    const refresh = () =>
      api<Generation>(`/v1/generations/${generationId}`).then((next) => {
        if (!cancelled) setGeneration(next);
        return next;
      });

    const startPolling = (intervalMs: number) => {
      if (poll !== undefined) return;
      poll = window.setInterval(() => {
        void refresh()
          .then((next) => {
            if (next && terminalStatuses.includes(next.status) && poll) {
              window.clearInterval(poll);
              poll = undefined;
            }
          })
          .catch(() => undefined);
      }, intervalMs);
    };

    const stopSource = () => {
      source?.close();
      source = null;
    };

    const scheduleReconnect = () => {
      if (cancelled || reconnectTimer !== undefined) return;
      const delay = Math.min(1000 * 2 ** reconnectAttempt, 8000);
      reconnectAttempt += 1;
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = undefined;
        void connectSse();
      }, delay);
    };

    async function connectSse() {
      if (cancelled) return;
      try {
        const current = await refresh().catch(() => null);
        if (cancelled) return;
        if (current && terminalStatuses.includes(current.status)) {
          stopSource();
          return;
        }
        const ticket = await api<{ url: string }>(`/v1/generations/${generationId}/events-ticket`);
        if (cancelled) return;
        stopSource();
        source = new EventSource(resolveApiUrl(ticket.url));
        const handle = (event: MessageEvent) => {
          reconnectAttempt = 0;
          const payload = JSON.parse(event.data) as ProgressEvent;
          setProgress(payload);
          void refresh();
          if (terminalStatuses.includes(payload.status)) {
            stopSource();
          }
        };
        source.onmessage = handle;
        source.addEventListener("generation.progress", handle as EventListener);
        source.onerror = () => {
          stopSource();
          if (cancelled) return;
          scheduleReconnect();
        };
      } catch {
        if (cancelled) return;
        startPolling(1000);
        scheduleReconnect();
      }
    }

    void refresh().catch(() => undefined);
    startPolling(2500);
    void connectSse();

    return () => {
      cancelled = true;
      stopSource();
      if (poll !== undefined) window.clearInterval(poll);
      if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer);
    };
  }, [generationId]);

  const shots = generation?.storyboard?.shots ?? [];
  const videoReady = generation?.status === "completed" && generation.output_asset_id;
  const running =
    generation &&
    !["completed", "failed", "cancelled"].includes(generation.status);

  useEffect(() => {
    if (!generation?.output_asset_id) return;
    mediaUrl(generation.output_asset_id).then(setVideoSrc).catch(() => undefined);
  }, [generation?.output_asset_id]);

  const percent = useMemo(() => {
    const total = progress?.progress.total || generation?.progress_total || 1;
    const completed = progress?.progress.completed || generation?.progress_completed || 0;
    return Math.min(100, Math.round((completed / total) * 100));
  }, [generation, progress]);

  async function regenerate(shotId: string) {
    if (!generation) return;
    setBusyShot(shotId);
    try {
      await api(`/v1/generations/${generation.id}/shots/${shotId}/regenerate`, {
        method: "POST",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setBusyShot(null);
    }
  }

  async function cancel() {
    if (!generation) return;
    await api(`/v1/generations/${generation.id}/cancel`, { method: "POST" });
    const next = await api<Generation>(`/v1/generations/${generation.id}`);
    setGeneration(next);
  }

  async function rebuild() {
    if (!generation) return;
    await api(`/v1/generations/${generation.id}/reassemble`, { method: "POST" });
  }

  return (
    <div className="zy-home min-h-full">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--home-line)] px-4 py-3 md:px-6">
        <div className="min-w-0">
          <Link href="/studio/projects" className="zy-home-muted zy-home-focus text-[13px]">
            {locale === "en" ? "All projects" : "Tous les projets"}
          </Link>
          <h1 className="zy-home-ink mt-1 truncate text-[20px] leading-7 font-semibold">
            {project?.title ?? t.film}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/studio/edit?project=${params.id}`}
            className="zy-home-focus inline-flex h-9 items-center rounded-xl px-3 text-[13px] font-medium text-[var(--home-ink)]"
          >
            {locale === "en" ? "Open editor" : "Ouvrir le montage"}
          </Link>
          <button
            type="button"
            onClick={() => setRenaming(true)}
            className="zy-home-focus inline-flex h-9 items-center rounded-xl px-3 text-[13px] font-medium text-[var(--home-ink)]"
          >
            {locale === "en" ? "Rename" : "Renommer"}
          </button>
          <button
            type="button"
            onClick={() => setDeleting(true)}
            className="zy-home-focus inline-flex h-9 items-center rounded-xl px-3 text-[13px] font-medium text-[var(--home-danger)]"
          >
            {locale === "en" ? "Delete" : "Supprimer"}
          </button>
        </div>
      </div>
    <div className="grid min-h-full lg:grid-cols-[320px_1fr]">
      <aside className="border-r border-[#1c1c19]/[0.06] bg-[#f8f9f4] p-4">
        <div className="text-[11px] uppercase tracking-wider text-[#6b6c66]">
          {t.generationPanel}
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#1c1c19]">
          {generation?.story?.title ?? project?.title ?? t.film}
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#6b6c66]">
          {generation?.story?.logline ?? (project?.prompt ? visiblePrompt(project.prompt) : undefined)}
        </p>

        <div className="mt-4 rounded-2xl border border-[#1c1c19]/[0.06] bg-[#f8f9f4] p-3">
          <div className="flex justify-between font-mono text-xs text-[#6b6c66]">
            <span>{progress?.message ?? generation?.current_step ?? generation?.status}</span>
            <span>{percent}%</span>
          </div>
          <Progress value={percent} className="mt-2 h-1.5 bg-[#1c1c19]/10" />
          <p className="mt-2 font-mono text-[11px] uppercase tracking-wider text-[#55750a]">
            {generation?.status}
          </p>
        </div>

        {error && <p className="mt-3 text-sm text-[#d3182a]">{error}</p>}
        {generation?.error_message && (
          <p className="mt-3 text-sm text-[#d3182a]">{generation.error_message}</p>
        )}

        {generation?.story && (
          <div className="mt-3 rounded-2xl border border-[#1c1c19]/[0.06] bg-[#f8f9f4] p-3">
            <div className="text-[11px] uppercase tracking-wider text-[#6b6c66]">{t.storyPanel}</div>
            <p className="mt-2 text-sm leading-6 text-[#6b6c66]">
              {generation.story.beginning} {generation.story.conflict}{" "}
              {generation.story.climax} {generation.story.resolution}
            </p>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-2">
          {running && (
            <Button variant="secondary" className="h-10 rounded-xl" onClick={cancel}>
              {t.cancelGeneration}
            </Button>
          )}
          {generation?.status === "completed" && (
            <Button variant="secondary" className="h-10 rounded-xl" onClick={rebuild}>
              {t.reassemble}
            </Button>
          )}
        </div>
      </aside>

      <section className="hf-dot-grid p-4 md:p-6">
        <div className="flex min-h-[420px] items-center justify-center rounded-[20px] border border-[#1c1c19]/[0.06] bg-[#f8f9f4] p-4">
          {videoReady && videoSrc ? (
            <video
              className={
                project?.format === "vertical"
                  ? "mx-auto max-h-[70vh] w-auto rounded-2xl bg-black"
                  : "max-h-[70vh] w-full rounded-2xl bg-black"
              }
              src={videoSrc}
              preload="metadata"
              controls
            />
          ) : (
            <div className="text-center">
              <div className="text-xs uppercase tracking-[0.25em] text-[#55750a]">
                {generation?.status ?? "queued"}
              </div>
              <p className="mt-3 text-2xl font-semibold text-[#1c1c19]">
                {progress?.message ?? t.preparingFilm}
              </p>
            </div>
          )}
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shots.map((shot) => (
            <Card
              key={shot.id}
              className="rounded-2xl border-0 bg-[#f8f9f4] py-4 ring-[#1c1c19]/[0.06]"
            >
              <CardContent className="px-4">
                <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-[#6b6c66]">
                  <span>
                    {t.shot} {shot.index}
                  </span>
                  <span>{shot.duration_seconds}s</span>
                </div>
                <p className="mt-2 text-sm leading-6 text-[#1c1c19]">{shot.action}</p>
                {shot.dialogue && (
                  <p className="mt-2 text-xs text-[#55750a]">« {shot.dialogue} »</p>
                )}
                <p className="mt-2 text-[11px] text-[#6b6c66]">
                  {shot.camera} · {shot.audio_mode === "lipsync" ? t.lipSync : t.voiceOver}
                </p>
                <Button
                  variant="link"
                  className="mt-2 h-auto px-0 text-[#55750a]"
                  disabled={busyShot === shot.id}
                  onClick={() => regenerate(shot.id)}
                >
                  {t.regenerateShot}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </div>
      <RenameProjectDialog
        project={renaming ? project : null}
        copy={dialogCopy}
        onClose={() => setRenaming(false)}
        onRenamed={setProject}
      />
      <DeleteProjectDialog
        project={deleting ? project : null}
        copy={dialogCopy}
        onClose={() => setDeleting(false)}
        onDeleted={() => router.push("/studio/projects")}
      />
    </div>
  );
}
