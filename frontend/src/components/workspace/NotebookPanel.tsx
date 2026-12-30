"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Image as ImageIcon, Music, Video } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { MediaVisual } from "@/components/MediaVisual";
import {
  defaultWorkspaceNotebook,
  ensureWorkspaceStore,
  readWorkspaceNotebook,
  subscribeWorkspaceStore,
  writeWorkspaceNotebook,
  type WorkspaceNotebook,
  type WorkspaceNotebookKind,
} from "@/components/workspace/workspaceStore";
import { workspaceProjectHref } from "@/components/workspace/workspaceNav";
import { useWorkspaceProjectId } from "@/components/workspace/WorkspaceProjectContext";
import { api } from "@/lib/api";
import { DEFAULT_PIPELINE, PIPELINE_MODELS } from "@/lib/pipeline-models";
import type { Project } from "@/lib/types";

const COPY = {
  fr: {
    kicker: "Génération",
    title: "Carnet",
    lead: "Page de travail : décrivez le plan, choisissez le type et le modèle, puis générez dans le flux Zyliad.",
    prompt: "Prompt",
    promptPlaceholder: "Décrivez l’image, le plan ou le son à générer…",
    kind: "Type",
    model: "Modèle",
    generate: "Générer",
    required: "Écrivez un prompt avant de générer.",
    recent: "Projets récents",
    emptyRecent: "Aucun projet récent. La génération ouvrira quand même la création.",
    loadError: "Les projets n’ont pas pu être chargés.",
    retry: "Réessayer",
    drafts: "Brouillons du carnet",
    emptyDrafts: "Les générations lancées depuis cette page apparaîtront ici.",
    open: "Ouvrir",
    kinds: { image: "Image", video: "Vidéo", audio: "Audio" },
    loading: "Chargement du carnet…",
  },
  en: {
    kicker: "Generation",
    title: "Notebook",
    lead: "Hands-on page: describe the shot, pick a type and model, then generate in the Zyliad flow.",
    prompt: "Prompt",
    promptPlaceholder: "Describe the image, shot, or sound to generate…",
    kind: "Type",
    model: "Model",
    generate: "Generate",
    required: "Write a prompt before generating.",
    recent: "Recent projects",
    emptyRecent: "No recent projects. Generate still opens create.",
    loadError: "Projects could not be loaded.",
    retry: "Retry",
    drafts: "Notebook drafts",
    emptyDrafts: "Generations started from this page will land here.",
    open: "Open",
    kinds: { image: "Image", video: "Video", audio: "Audio" },
    loading: "Loading notebook…",
  },
} as const;

const KIND_MODELS: Record<WorkspaceNotebookKind, { id: string; name: string }[]> = {
  image: PIPELINE_MODELS.image.map((item) => ({ id: item.id, name: item.name })),
  video: PIPELINE_MODELS.video.map((item) => ({ id: item.id, name: item.name })),
  audio: PIPELINE_MODELS.audio.map((item) => ({ id: item.id, name: item.name })),
};

const DEFAULT_KIND_MODEL: Record<WorkspaceNotebookKind, string> = {
  image: DEFAULT_PIPELINE.image,
  video: DEFAULT_PIPELINE.video,
  audio: DEFAULT_PIPELINE.audio,
};

function nowIso() {
  return new Date().toISOString();
}

function newId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `note-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function normalizeNotebook(store: WorkspaceNotebook): WorkspaceNotebook {
  const kind = store.kind;
  const models = KIND_MODELS[kind];
  const modelHint =
    store.modelHint && models.some((item) => item.id === store.modelHint)
      ? store.modelHint
      : DEFAULT_KIND_MODEL[kind];
  return { ...store, modelHint };
}

function composedPrompt(
  kind: WorkspaceNotebookKind,
  prompt: string,
  modelHint: string,
  locale: "fr" | "en",
) {
  const model = KIND_MODELS[kind].find((item) => item.id === modelHint)?.name ?? modelHint;
  if (locale === "en") {
    if (kind === "image") return `Generate an image with ${model}: ${prompt}`;
    if (kind === "audio") return `Generate audio with ${model}: ${prompt}`;
    return `Generate a video with ${model}: ${prompt}`;
  }
  if (kind === "image") return `Génère une image avec ${model} : ${prompt}`;
  if (kind === "audio") return `Génère un audio avec ${model} : ${prompt}`;
  return `Génère une vidéo avec ${model} : ${prompt}`;
}

export function NotebookPanel() {
  const router = useRouter();
  const { locale } = useLanguage();
  const lang = locale === "en" ? "en" : "fr";
  const copy = COPY[lang];
  const projectId = useWorkspaceProjectId();
  const [store, setStore] = useState<WorkspaceNotebook | null>(null);
  const [touched, setTouched] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectStatus, setProjectStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    ensureWorkspaceStore(projectId);
    setStore(normalizeNotebook(readWorkspaceNotebook(projectId)));
    return subscribeWorkspaceStore(() => {
      setStore(normalizeNotebook(readWorkspaceNotebook(projectId)));
    });
  }, [projectId]);

  const loadProjects = async () => {
    setProjectStatus("loading");
    try {
      const items = await api<Project[]>("/v1/projects");
      setProjects(Array.isArray(items) ? items : []);
      setProjectStatus("ready");
    } catch {
      setProjects([]);
      setProjectStatus("error");
    }
  };

  useEffect(() => {
    void loadProjects();
  }, []);

  const models = KIND_MODELS[store?.kind ?? "video"];
  const promptInvalid = touched && !store?.prompt.trim();

  const recent = useMemo(
    () =>
      [...projects].sort((a, b) => {
        const left = Date.parse(b.updated_at || b.created_at) || 0;
        const right = Date.parse(a.updated_at || a.created_at) || 0;
        return left - right;
      }),
    [projects],
  );

  function persist(next: WorkspaceNotebook) {
    const normalized = normalizeNotebook(next);
    setStore(normalized);
    writeWorkspaceNotebook(normalized, projectId);
  }

  function setKind(kind: WorkspaceNotebookKind) {
    if (!store) return;
    persist({ ...store, kind, modelHint: DEFAULT_KIND_MODEL[kind] });
  }

  function onGenerate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTouched(true);
    if (!store) return;
    const prompt = store.prompt.trim();
    if (!prompt) return;
    persist({
      ...store,
      prompt,
      drafts: [
        {
          id: newId(),
          prompt,
          kind: store.kind,
          modelHint: store.modelHint,
          createdAt: nowIso(),
        },
        ...store.drafts,
      ].slice(0, 20),
    });
    const params = new URLSearchParams();
    params.set("prompt", composedPrompt(store.kind, prompt, store.modelHint, lang));
    if (store.kind === "video") params.set("model", store.modelHint);
    params.set("kind", store.kind);
    if (projectId) params.set("project", projectId);
    router.push(`/studio/create?${params.toString()}`);
  }

  if (!store) {
    return (
      <div className="min-h-full bg-[#141414] px-5 py-6 text-[13px] text-[#8a8a8a]">{copy.loading}</div>
    );
  }

  return (
    <div className="min-h-full bg-[#141414] text-white">
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6 px-5 py-6">
        <header>
          <p className="text-[12px] tracking-[0.08em] text-[#8a8a8a] uppercase">{copy.kicker}</p>
          <h1 className="mt-1 text-[20px] leading-6 font-semibold tracking-[-0.02em]">{copy.title}</h1>
          <p className="mt-2 max-w-[640px] text-[13px] leading-5 text-[#9a9a9a]">{copy.lead}</p>
        </header>

        <form
          onSubmit={onGenerate}
          className="rounded-xl border border-white/[0.06] bg-[#1a1a1a] p-4"
        >
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] text-[#9a9a9a]">{copy.prompt}</span>
            <textarea
              value={store.prompt}
              onChange={(event) => persist({ ...store, prompt: event.target.value })}
              onBlur={() => setTouched(true)}
              placeholder={copy.promptPlaceholder}
              aria-invalid={promptInvalid}
              className="min-h-[140px] resize-y rounded-lg border border-white/[0.08] bg-[#141414] px-3 py-2 text-[14px] leading-5 text-white outline-none placeholder:text-[#5c5c5c] focus:border-white/20"
            />
            {promptInvalid ? (
              <span role="alert" className="text-[12px] text-[#ff8a8a]">
                {copy.required}
              </span>
            ) : null}
          </label>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <fieldset>
              <legend className="text-[13px] text-[#9a9a9a]">{copy.kind}</legend>
              <div className="mt-1.5 flex gap-1.5">
                {(["image", "video", "audio"] as const).map((kind) => {
                  const Icon = kind === "image" ? ImageIcon : kind === "video" ? Video : Music;
                  const selected = store.kind === kind;
                  return (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => setKind(kind)}
                      className={`inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg text-[13px] ${
                        selected
                          ? "bg-white text-[#141414]"
                          : "bg-white/[0.06] text-[#d0d0d0] hover:bg-white/[0.1]"
                      }`}
                    >
                      <Icon size={13} />
                      {copy.kinds[kind]}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] text-[#9a9a9a]">{copy.model}</span>
              <select
                value={store.modelHint || defaultWorkspaceNotebook().modelHint || DEFAULT_KIND_MODEL[store.kind]}
                onChange={(event) => persist({ ...store, modelHint: event.target.value })}
                className="h-8 rounded-lg border border-white/[0.08] bg-[#141414] px-2 text-[13px] text-white outline-none focus:border-white/20"
              >
                {models.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <button
            type="submit"
            className="mt-4 inline-flex h-9 items-center rounded-lg bg-[#d1fe17] px-4 text-[13px] font-medium text-[#1a1a1a]"
          >
            {copy.generate}
          </button>
        </form>

        <section>
          <h2 className="text-[13px] font-medium text-white">{copy.drafts}</h2>
          {store.drafts.length === 0 ? (
            <p className="mt-2 text-[13px] text-[#8a8a8a]">{copy.emptyDrafts}</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2">
              {store.drafts.map((draft) => (
                <li
                  key={draft.id}
                  className="rounded-lg border border-white/[0.06] bg-[#1a1a1a] px-3 py-2"
                >
                  <p className="text-[12px] text-[#8a8a8a]">
                    {copy.kinds[draft.kind]} · {draft.modelHint || DEFAULT_KIND_MODEL[draft.kind]}
                  </p>
                  <p className="mt-1 text-[13px] text-[#e6e6e6]">{draft.prompt}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className="text-[13px] font-medium text-white">{copy.recent}</h2>
          {projectStatus === "loading" ? (
            <p className="mt-2 text-[13px] text-[#8a8a8a]">{copy.loading}</p>
          ) : null}
          {projectStatus === "error" ? (
            <p className="mt-2 flex items-center gap-2 text-[13px] text-[#8a8a8a]">
              {copy.loadError}
              <button type="button" onClick={() => void loadProjects()} className="text-[#d1fe17]">
                {copy.retry}
              </button>
            </p>
          ) : null}
          {projectStatus === "ready" && recent.length === 0 ? (
            <p className="mt-2 text-[13px] text-[#8a8a8a]">{copy.emptyRecent}</p>
          ) : null}
          {projectStatus === "ready" && recent.length > 0 ? (
            <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {recent.slice(0, 9).map((project, index) => (
                <li key={project.id}>
                  <Link
                    href={workspaceProjectHref(project.id)}
                    className="block overflow-hidden rounded-xl border border-white/[0.06] bg-[#1a1a1a] hover:border-white/[0.12]"
                  >
                    <MediaVisual title={project.title} index={index} className="h-28" hideTitle />
                    <div className="px-3 py-2">
                      <p className="truncate text-[13px] font-medium text-white">{project.title}</p>
                      <p className="mt-0.5 truncate text-[12px] text-[#8a8a8a]">{project.prompt}</p>
                      <p className="mt-1 text-[12px] text-[#d1fe17]">{copy.open}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      </div>
    </div>
  );
}
