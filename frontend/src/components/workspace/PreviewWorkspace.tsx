"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { workspaceProjectHref } from "@/components/workspace/workspaceNav";
import { useWorkspaceProjectId } from "@/components/workspace/WorkspaceProjectContext";
import { api, mediaUrl } from "@/lib/api";
import type { Generation, Project } from "@/lib/types";

const COMMENTS_KEY = "zyliad-workspace-preview-comments";

const COPY = {
  fr: {
    kicker: "Zyliad",
    title: "Aperçu",
    subtitle: "Regardez le dernier projet prêt, laissez un commentaire et copiez le lien.",
    loading: "Chargement de l’aperçu…",
    error: "Impossible de charger l’aperçu.",
    signIn: "Connectez-vous pour prévisualiser.",
    noProject: "Aucun projet prêt à visionner.",
    comments: "Commentaires",
    placeholder: "Ajouter un commentaire…",
    send: "Publier",
    copy: "Copier le lien",
    copied: "Copié",
    copyFailed: "Copie impossible",
    openEditor: "Ouvrir l’éditeur",
    openProject: "Ouvrir le projet",
    emptyComments: "Aucun commentaire pour ce projet.",
  },
  en: {
    kicker: "Zyliad",
    title: "Preview",
    subtitle: "Watch the latest ready project, leave a comment, and copy the preview link.",
    loading: "Loading preview…",
    error: "Couldn’t load the preview.",
    signIn: "Sign in to preview.",
    noProject: "No ready project to watch.",
    comments: "Comments",
    placeholder: "Add a comment…",
    send: "Post",
    copy: "Copy preview link",
    copied: "Copied",
    copyFailed: "Copy failed",
    openEditor: "Open editor",
    openProject: "Open project",
    emptyComments: "No comments for this project yet.",
  },
} as const;

type PreviewComment = {
  id: string;
  projectId: string;
  text: string;
  at: number;
};

function readComments(): PreviewComment[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(COMMENTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as PreviewComment[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeComments(comments: PreviewComment[]) {
  try {
    window.localStorage.setItem(COMMENTS_KEY, JSON.stringify(comments.slice(-200)));
  } catch {
    return;
  }
}

function latestReady(projects: Project[]) {
  return [...projects]
    .filter((project) => project.status === "ready")
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))[0] ?? null;
}

function PreviewCanvas() {
  const search = useSearchParams();
  const { locale } = useLanguage();
  const copy = COPY[locale === "en" ? "en" : "fr"];
  const requested = useWorkspaceProjectId() ?? search.get("project");
  const [projects, setProjects] = useState<Project[]>([]);
  const [project, setProject] = useState<Project | null>(null);
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [comments, setComments] = useState<PreviewComment[]>([]);
  const [draft, setDraft] = useState("");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  const load = useCallback(() => {
    api<Project[]>("/v1/projects")
      .then((list) => {
        const next = Array.isArray(list) ? list : [];
        setProjects(next);
        const chosen = (requested ? next.find((item) => item.id === requested) : null) ?? latestReady(next) ?? next[0] ?? null;
        setProject(chosen);
        setComments(readComments());
        setLoadError(null);
        setStatus("ready");
      })
      .catch((err: Error & { status?: number }) => {
        setLoadError(err.status === 401 ? copy.signIn : copy.error);
        setStatus("error");
      });
  }, [copy.error, copy.signIn, requested]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    if (!project) {
      void Promise.resolve().then(() => {
        if (!cancelled) setVideoSrc(null);
      });
      return () => {
        cancelled = true;
      };
    }
    void api<Generation[]>(`/v1/projects/${project.id}/generations`)
      .then(async (generations) => {
        const ready = generations.find((item) => item.status === "completed" && item.output_asset_id);
        if (!ready?.output_asset_id) {
          if (!cancelled) setVideoSrc(null);
          return;
        }
        const url = await mediaUrl(ready.output_asset_id);
        if (!cancelled) setVideoSrc(url);
      })
      .catch(() => {
        if (!cancelled) setVideoSrc(null);
      });
    return () => {
      cancelled = true;
    };
  }, [project]);

  const visibleComments = useMemo(
    () => comments.filter((comment) => comment.projectId === project?.id).sort((a, b) => a.at - b.at),
    [comments, project?.id],
  );

  const previewLink = useMemo(() => {
    if (typeof window === "undefined" || !project) return "";
    const url = new URL(`/studio/workspace/${project.id}/edits`, window.location.origin);
    url.searchParams.set("view", "preview");
    return url.toString();
  }, [project]);

  async function copyLink() {
    if (!previewLink) return;
    try {
      await navigator.clipboard.writeText(previewLink);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
    window.setTimeout(() => setCopyState("idle"), 2000);
  }

  function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !project) return;
    const next = [
      ...readComments(),
      { id: crypto.randomUUID(), projectId: project.id, text: text.slice(0, 800), at: Date.now() },
    ];
    writeComments(next);
    setComments(next);
    setDraft("");
  }

  return (
    <div className="min-h-full bg-[#141414] text-white">
      <div className="mx-auto flex w-full max-w-[1080px] flex-col gap-6 px-5 py-8 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium tracking-[0.16em] text-[#d1fe17] uppercase">{copy.kicker}</p>
            <h1 className="mt-2 text-[28px] leading-8 font-semibold tracking-[-0.03em]">{copy.title}</h1>
            <p className="mt-2 max-w-2xl text-[14px] leading-5 text-[#9a9a9a]">{copy.subtitle}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="relative">
              <button
                type="button"
                onClick={() => void copyLink()}
                disabled={!previewLink}
                className="h-10 rounded-xl bg-white px-3.5 text-[13px] font-medium text-[#141414] disabled:opacity-50"
              >
                {copy.copy}
              </button>
              <span className="sr-only" role="status">
                {copyState === "copied" ? copy.copied : copyState === "failed" ? copy.copyFailed : ""}
              </span>
            </span>
            {project ? (
              <>
                <Link
                  href={`/studio/edit?project=${encodeURIComponent(project.id)}`}
                  className="inline-flex h-10 items-center rounded-xl border border-white/[0.1] px-3.5 text-[13px]"
                >
                  {copy.openEditor}
                </Link>
                <Link
                  href={workspaceProjectHref(project.id)}
                  className="inline-flex h-10 items-center rounded-xl px-3 text-[13px] text-[#9a9a9a]"
                >
                  {copy.openProject}
                </Link>
              </>
            ) : null}
          </div>
        </div>

        {copyState !== "idle" ? (
          <p className="text-[12px] text-[#d1fe17]" role="status">
            {copyState === "copied" ? copy.copied : copy.copyFailed}
          </p>
        ) : null}

        {status === "loading" ? <p className="text-[14px] text-[#9a9a9a]">{copy.loading}</p> : null}
        {status === "error" ? <p className="text-[14px] text-[#9a9a9a]">{loadError ?? copy.error}</p> : null}

        {status === "ready" ? (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-black">
              {videoSrc ? (
                <video src={videoSrc} controls playsInline className="aspect-video w-full bg-black object-contain" />
              ) : (
                <div className="grid aspect-video place-items-center px-6 text-center text-[13px] text-[#8a8a8a]">
                  {project ? project.title : copy.noProject}
                </div>
              )}
              {project ? <p className="border-t border-white/[0.06] px-4 py-3 text-[13px]">{project.title}</p> : null}
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#1b1b1b] p-4">
              {projects.length > 0 ? (
                <label className="mb-4 flex flex-col gap-1 text-[12px] text-[#9a9a9a]">
                  {locale === "en" ? "Project" : "Projet"}
                  <select
                    value={project?.id ?? ""}
                    onChange={(event) => setProject(projects.find((item) => item.id === event.target.value) ?? null)}
                    className="h-10 rounded-lg border border-white/[0.1] bg-[#141414] px-3 text-[13px] text-white"
                  >
                    {projects.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              <h2 className="text-[14px] font-medium">{copy.comments}</h2>
              <ul className="mt-3 max-h-64 space-y-2 overflow-auto">
                {visibleComments.length === 0 ? (
                  <li className="text-[12px] text-[#8a8a8a]">{copy.emptyComments}</li>
                ) : (
                  visibleComments.map((comment) => (
                    <li key={comment.id} className="rounded-lg bg-[#141414] px-3 py-2 text-[13px] leading-5">
                      {comment.text}
                    </li>
                  ))
                )}
              </ul>

              <form className="mt-4" onSubmit={submitComment} aria-labelledby="preview-comment-heading">
                <label id="preview-comment-heading" htmlFor="preview-comment" className="sr-only">
                  {copy.placeholder}
                </label>
                <textarea
                  id="preview-comment"
                  name="comment"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                      event.currentTarget.form?.requestSubmit();
                    }
                  }}
                  placeholder={copy.placeholder}
                  rows={3}
                  className="w-full resize-y rounded-lg border border-white/[0.1] bg-[#141414] px-3 py-2 text-[13px] text-white outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#d1fe17]"
                />
                <button
                  type="submit"
                  disabled={!draft.trim() || !project}
                  className="mt-2 h-9 w-full rounded-lg bg-[#d1fe17] text-[12px] font-medium text-[#1a1a1a] disabled:opacity-50"
                >
                  {copy.send}
                </button>
              </form>
            </div>
          </div>
        ) : null}

        {projects.length === 0 && status === "ready" ? <p className="text-[13px] text-[#8a8a8a]">{copy.noProject}</p> : null}
      </div>
    </div>
  );
}

export function PreviewWorkspace() {
  return (
    <Suspense fallback={<div className="min-h-full bg-[#141414]" />}>
      <PreviewCanvas />
    </Suspense>
  );
}
