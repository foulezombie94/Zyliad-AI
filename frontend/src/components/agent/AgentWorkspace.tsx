"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  BookOpen,
  Clapperboard,
  Download,
  FileText,
  Image as ImageIcon,
  LayoutGrid,
  NotebookPen,
  Paperclip,
  Sparkles,
  Square,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { api, mediaUrl } from "@/lib/api";
import { SimpleMontage } from "@/components/editor/SimpleMontage";
import { fileToBase64 } from "@/lib/file";
import { takeHomeDraft } from "@/lib/homeDraft";
import { DEFAULT_PIPELINE, pipelineModel } from "@/lib/pipeline-models";
import { workspaceProjectHref } from "@/components/workspace/workspaceNav";
import type { Generation, MeResponse } from "@/lib/types";

type AskTool = {
  name: string;
  label: string;
  status: string;
  summary: string;
  href?: string | null;
};

type AskAction = {
  label: string;
  href: string;
};

type AskResponse = {
  reply: string;
  tools: AskTool[];
  actions: AskAction[];
  suggestions: string[];
};

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  images?: string[];
  tools?: AskTool[];
  actions?: AskAction[];
};

type AgentAttachment = {
  id: string;
  name: string;
  type: string;
  base64: string;
};

type AgentMode = "auto" | "story" | "character" | "production" | "edit" | "content";
type CreateView = "overview" | "context" | "brief" | "notebook" | "preview";
type CreateTab = "project" | "edit" | "preview";

type CanvasCard = {
  id: string;
  index: number;
  title: string;
  summary: string;
  href: string;
  kind: "cut" | "export" | "asset" | "note";
};

const COPY = {
  fr: {
    agent: "Carnet",
    untitled: "Nouveau projet",
    placeholder: "Décrivez ce que vous voulez générer…",
    attach: "Joindre un fichier",
    send: "Générer",
    stop: "Arrêter",
    emptyChat: "Les échanges du projet apparaîtront ici.",
    emptyCanvas: "Aucun élément à afficher",
    context: "Contexte",
    page: "Page 1",
    pages: "Pages",
    outline: "Plan",
    overview: "Vue d’ensemble",
    briefs: "Briefs",
    notebook: "Carnet",
    edits: "Montages",
    exports: "Exports",
    workspace: "Studio Zyliad",
    account: "Compte",
    back: "Retour au studio",
    share: "Partager",
    tabs: { project: "Projet", edit: "Montage", preview: "Aperçu" },
    images: "Images",
    videos: "Vidéos",
    landscape: "Paysage (16:9)",
    duration: "8s",
    ready: "Prêt",
    working: "En cours",
    completed: "terminé",
    openEditor: "Ouvrir le montage",
    open: "Ouvrir",
    noEdits: "Aucune modif.",
    brief: "Brief créatif",
    error: "La réponse n’a pas pu aboutir.",
    creditsHint: "Une production réserve 24 crédits.",
    disclaimer: "Relisez le résultat avant de l’utiliser.",
    modes: {
      auto: "Auto",
      story: "Histoire",
      character: "Personnage",
      production: "Production",
      edit: "Montage",
      content: "Contenu",
    },
    starters: [
      "Écris un film court de 30 secondes sur une rencontre dans un train de nuit.",
      "Crée une pub produit de 20 secondes pour un casque audio.",
      "Liste mes films",
      "Combien de crédits me reste-t-il ?",
    ],
  },
  en: {
    agent: "Notebook",
    untitled: "New project",
    placeholder: "Describe what you want to generate…",
    attach: "Attach a file",
    send: "Generate",
    stop: "Stop",
    emptyChat: "Project conversation will land here.",
    emptyCanvas: "No items to display",
    context: "Context",
    page: "Page 1",
    pages: "Pages",
    outline: "Outline",
    overview: "Overview",
    briefs: "Briefs",
    notebook: "Notebook",
    edits: "Edits",
    exports: "Exports",
    workspace: "Zyliad Studio",
    account: "Account",
    back: "Back to studio",
    share: "Share",
    tabs: { project: "Project", edit: "Edit", preview: "Preview" },
    images: "Images",
    videos: "Videos",
    landscape: "Landscape (16:9)",
    duration: "8s",
    ready: "Ready",
    working: "Working",
    completed: "completed",
    openEditor: "Open edit",
    open: "Open",
    noEdits: "No edits",
    brief: "Creative brief",
    error: "The reply could not be completed.",
    creditsHint: "A production reserves 24 credits.",
    disclaimer: "Review the result before using it.",
    modes: {
      auto: "Auto",
      story: "Story",
      character: "Character",
      production: "Production",
      edit: "Edit",
      content: "Content",
    },
    starters: [
      "Write a 30-second short film about a meeting on a night train.",
      "Create a 20-second product ad for over-ear headphones.",
      "List my films",
      "How many credits do I have left?",
    ],
  },
} as const;

function studioHref(href: string) {
  if (href === "/studio/story" || href.startsWith("/studio/story?")) return "/studio/create";
  if (href === "/studio/ask" || href.startsWith("/studio/ask?")) return "/studio/create";
  if (href === "/studio/agent" || href.startsWith("/studio/agent?")) return "/studio/create";
  const projectMatch = href.match(/^\/studio\/projects\/([^/?#]+)/);
  if (projectMatch) {
    const generation = new URL(href, "http://zyliad.local").searchParams.get("generation");
    return workspaceProjectHref(projectMatch[1], generation);
  }
  return href;
}

function profileInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Z";
  const letters = parts.length === 1 ? parts[0].slice(0, 2) : `${parts[0][0]}${parts[1][0]}`;
  return letters.toUpperCase();
}

function cardKind(href: string): CanvasCard["kind"] {
  if (href.includes("/studio/edit")) return "cut";
  if (href.includes("/studio/projects/") || href.includes("/studio/workspace/")) return "export";
  if (href.includes("/studio/characters") || href.includes("/studio/content")) return "asset";
  return "note";
}

export function AgentWorkspace() {
  const { locale } = useLanguage();
  const isEn = locale === "en";
  const copy = COPY[isEn ? "en" : "fr"];
  const [title, setTitle] = useState<string>(copy.untitled);
  const [input, setInput] = useState("");
  const [brief, setBrief] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [cards, setCards] = useState<CanvasCard[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [attachments, setAttachments] = useState<AgentAttachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [projectHref, setProjectHref] = useState<string | null>(null);
  const [mode] = useState<AgentMode>("production");
  const [generation, setGeneration] = useState<Generation | null>(null);
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [entered, setEntered] = useState(false);
  const [view, setView] = useState<CreateView>("overview");
  const [tab, setTab] = useState<CreateTab>("project");
  const [modelId, setModelId] = useState<string>(DEFAULT_PIPELINE.video);
  const [me, setMe] = useState<MeResponse | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bootedRef = useRef(false);
  const sendRef = useRef<(text: string, files?: AgentAttachment[]) => Promise<void>>(async () => undefined);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages, loading]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    void api<MeResponse>("/v1/me")
      .then(setMe)
      .catch(() => undefined);
  }, []);

  async function send(text: string, files: AgentAttachment[] = attachments) {
    const content = text.trim();
    if ((!content && files.length === 0) || loading) return;
    const images = files.map((file) => file.base64);
    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: content || files.map((file) => file.name).join(", "),
      images: images.length > 0 ? images : undefined,
    };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setInput("");
    setAttachments([]);
    setLoading(true);
    setError(null);
    if (!brief && content) {
      setBrief(content);
      setTitle(content.slice(0, 42) || copy.untitled);
    }
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const result = await api<AskResponse>("/v1/ask", {
        method: "POST",
        signal: controller.signal,
        body: JSON.stringify({
          locale,
          model: DEFAULT_PIPELINE.video,
          pipeline: DEFAULT_PIPELINE,
          mode,
          attachments: files.map((file) => ({
            name: file.name,
            kind: file.type,
            image_base64: file.base64,
          })),
          messages: nextMessages.map((message) => ({
            role: message.role,
            content: message.content,
          })),
        }),
      });
      const assistant: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: result.reply,
        tools: result.tools,
        actions: result.actions,
      };
      setMessages((current) => [...current, assistant]);
      setSuggestions(result.suggestions ?? []);
      const nextCards: CanvasCard[] = [];
      for (const tool of result.tools ?? []) {
        if (!tool.href) continue;
        const href = studioHref(tool.href);
        nextCards.push({
          id: crypto.randomUUID(),
          index: 0,
          title: tool.label,
          summary: tool.summary,
          href,
          kind: cardKind(href),
        });
        if (href.startsWith("/studio/projects/") || href.startsWith("/studio/workspace/")) setProjectHref(href);
        const generationId = new URL(href, window.location.origin).searchParams.get("generation");
        if (generationId) {
          void api<Generation>(`/v1/generations/${generationId}`).then(setGeneration).catch(() => undefined);
        }
      }
      for (const action of result.actions ?? []) {
        const href = studioHref(action.href);
        if (nextCards.some((card) => card.href === href)) continue;
        nextCards.push({
          id: crypto.randomUUID(),
          index: 0,
          title: action.label,
          summary: result.reply.slice(0, 140),
          href,
          kind: cardKind(href),
        });
        if (href.startsWith("/studio/projects/") || href.startsWith("/studio/workspace/")) setProjectHref(href);
        const generationId = new URL(href, window.location.origin).searchParams.get("generation");
        if (generationId) {
          void api<Generation>(`/v1/generations/${generationId}`).then(setGeneration).catch(() => undefined);
        }
      }
      if (nextCards.length > 0) {
        setCards((current) => {
          const merged = [...nextCards, ...current];
          return merged.map((card, index) => ({ ...card, index: merged.length - index + 1 }));
        });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setError(null);
      } else {
        setError(err instanceof Error ? err.message : copy.error);
      }
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  }

  sendRef.current = send;

  useEffect(() => {
    if (!generation?.id) return;
    if (["completed", "failed", "cancelled"].includes(generation.status)) {
      if (generation.output_asset_id) {
        void mediaUrl(generation.output_asset_id).then(setVideoSrc).catch(() => setVideoSrc(null));
      }
      return;
    }
    const timer = window.setInterval(() => {
      void api<Generation>(`/v1/generations/${generation.id}`)
        .then((next) => setGeneration(next))
        .catch(() => undefined);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [generation?.id, generation?.status, generation?.output_asset_id]);

  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    const draft = takeHomeDraft();
    const params = new URLSearchParams(window.location.search);
    const queryText = (params.get("q") ?? params.get("prompt") ?? "").trim();
    const projectId = draft?.projectId || params.get("project");
    const wantsSend = params.get("send") === "1" || Boolean(draft);
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
    const text = draft?.text?.trim() || queryText;
    const files: AgentAttachment[] = draft?.attachment?.base64
      ? [
          {
            id: draft.attachment.id,
            name: draft.attachment.name,
            type: draft.attachment.type,
            base64: draft.attachment.base64,
          },
        ]
      : [];
    if (projectId) setProjectHref(workspaceProjectHref(projectId));
    if (draft?.model) setModelId(draft.model);
    if (params.get("model")) setModelId(params.get("model") || DEFAULT_PIPELINE.video);
    if (!text && files.length === 0) return;
    setInput(text);
    setBrief(text);
    if (text) setTitle(text.slice(0, 42));
    setAttachments(files);
    if (wantsSend) {
      queueMicrotask(() => {
        void sendRef.current(text, files);
      });
    }
  }, []);

  async function onFiles(list: FileList | null) {
    if (!list?.length) return;
    const next: AgentAttachment[] = [];
    for (const file of Array.from(list).slice(0, 4)) {
      if (!file.type.startsWith("image/")) continue;
      const encoded = await fileToBase64(file);
      next.push({
        id: crypto.randomUUID(),
        name: file.name,
        type: encoded.mime,
        base64: encoded.base64,
      });
    }
    setAttachments((current) => [...current, ...next].slice(0, 4));
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void send(input);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send(input);
    }
  }

  const canSend = !loading && (input.trim().length > 0 || attachments.length > 0);
  const videoModel = pipelineModel("video", modelId);
  const hasCanvasItems = Boolean(brief || generation || cards.length > 0 || videoSrc);
  const showEmpty = view === "overview" && !hasCanvasItems && !loading;
  const profileName = me?.display_name?.trim() || copy.workspace;
  const profileEmail = me?.email ?? copy.account;

  return (
    <div className="zy-create" data-enter={entered ? "true" : undefined} data-edit={tab === "edit" ? "true" : undefined}>
      <aside className="zy-create-rail" aria-label={copy.workspace}>
        <div className="zy-create-rail-top">
          <Link href="/studio" className="zy-create-back">
            {tab === "edit" ? (locale === "en" ? "Back" : "Retour") : copy.back}
          </Link>
          <p className="zy-create-workspace">{title}</p>
          <p className="zy-create-workspace-sub">{copy.workspace}</p>
        </div>

        <nav className="zy-create-nav">
          <button type="button" data-active={view === "overview" ? "true" : undefined} onClick={() => { setView("overview"); setTab("project"); }}>
            <LayoutGrid size={15} />
            {copy.overview}
          </button>
          <button type="button" data-active={view === "context" ? "true" : undefined} onClick={() => setView("context")}>
            <FileText size={15} />
            {copy.context}
          </button>
          <button type="button" data-active={view === "brief" ? "true" : undefined} onClick={() => setView("brief")}>
            <BookOpen size={15} />
            {copy.briefs}
          </button>
          <button type="button" data-active={view === "notebook" ? "true" : undefined} onClick={() => setView("notebook")}>
            <NotebookPen size={15} />
            {copy.notebook}
          </button>
          <button
            type="button"
            data-active={tab === "edit" ? "true" : undefined}
            onClick={() => {
              setTab("edit");
              setView("overview");
            }}
          >
            <Clapperboard size={15} />
            {copy.edits}
          </button>
          {projectHref ? (
            <Link href={projectHref}>
              <Download size={15} />
              {copy.exports}
            </Link>
          ) : (
            <span className="zy-create-nav-muted">
              <Download size={15} />
              {copy.exports}
            </span>
          )}
        </nav>

        <div className="zy-create-pages">
          <p>{copy.pages}</p>
          <button type="button" data-active="true" onClick={() => { setView("overview"); setTab("project"); }}>
            {copy.page}
          </button>
        </div>

        <div className="zy-create-outline">
          <p>{copy.outline}</p>
          {cards.length === 0 ? null : (
            <ul>
              {cards.map((card) => (
                <li key={card.id}>{card.title}</li>
              ))}
            </ul>
          )}
        </div>

        <Link href="/studio?settings=account" className="zy-create-profile" aria-label={profileName}>
          <span className="zy-create-avatar" aria-hidden="true">
            {profileInitials(profileName)}
          </span>
          <span className="zy-create-profile-copy">
            <span className="zy-create-profile-name">{profileName}</span>
            <span className="zy-create-profile-email">{profileEmail}</span>
          </span>
        </Link>
      </aside>

      <div className="zy-create-main">
        <header className="zy-create-top">
          <Link href="/studio" className="zy-create-mobile-back">
            {copy.back}
          </Link>
          <div className="zy-create-tabs" role="tablist" aria-label={copy.tabs.project}>
            {(["project", "edit", "preview"] as CreateTab[]).map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                data-active={tab === id ? "true" : undefined}
                onClick={() => {
                  setTab(id);
                  setView(id === "preview" ? "preview" : "overview");
                }}
              >
                {copy.tabs[id]}
              </button>
            ))}
          </div>
          <div className="zy-create-top-actions">
            {projectHref ? (
              <Link href={projectHref} className="zy-create-share">
                {copy.share}
              </Link>
            ) : null}
            <Link href="/studio?settings=account" className="zy-create-avatar zy-create-avatar-mobile" aria-label={profileName}>
              {profileInitials(profileName)}
            </Link>
          </div>
        </header>

        <section className="zy-create-canvas" aria-label={copy.page} data-edit={tab === "edit" ? "true" : undefined}>
          {tab === "edit" ? <SimpleMontage embedded /> : null}
          {tab === "edit" ? null : showEmpty ? (
            <div className="zy-create-empty">
              <span className="zy-create-empty-icon" aria-hidden="true">
                <Sparkles size={28} />
              </span>
              <p>{copy.emptyCanvas}</p>
            </div>
          ) : null}

          {tab !== "edit" && view === "notebook" ? (
            <div className="zy-create-notebook">
              {messages.length === 0 ? <p className="zy-create-muted">{copy.emptyChat}</p> : null}
              {messages.map((message) => (
                <article key={message.id} className="zy-create-note" data-role={message.role}>
                  <p>{message.content}</p>
                </article>
              ))}
              {loading ? <p className="zy-create-muted">{copy.working}…</p> : null}
              {error ? <p className="zy-create-error">{error}</p> : null}
              <div ref={endRef} />
            </div>
          ) : null}

          {tab !== "edit" && (view === "context" || view === "brief") ? (
            <div className="zy-create-panel">
              <h2>{view === "brief" ? copy.brief : copy.context}</h2>
              <p>{brief || copy.emptyCanvas}</p>
            </div>
          ) : null}

          {tab !== "edit" && view === "preview" ? (
            <div className="zy-create-panel">
              {videoSrc ? <video className="zy-create-video" src={videoSrc} controls playsInline /> : <p>{copy.emptyCanvas}</p>}
            </div>
          ) : null}

          {tab !== "edit" && view === "overview" && hasCanvasItems ? (
            <div className="zy-create-board">
              {brief ? (
                <article className="zy-create-card">
                  <h2>{copy.brief}</h2>
                  <p>{brief}</p>
                </article>
              ) : null}
              {generation ? (
                <article className="zy-create-card">
                  <div className="zy-create-card-top">
                    <h2>{generation.status}</h2>
                    <span>
                      {generation.progress_completed}/{generation.progress_total}
                    </span>
                  </div>
                  <p>{generation.current_step || generation.error_message || copy.working}</p>
                  {videoSrc ? <video className="zy-create-video" src={videoSrc} controls playsInline /> : null}
                  {projectHref ? (
                    <div className="zy-create-card-actions">
                      <Link href={projectHref}>{copy.open}</Link>
                      <button type="button" onClick={() => setTab("edit")}>
                        {copy.openEditor}
                      </button>
                    </div>
                  ) : null}
                </article>
              ) : null}
              {cards.map((card) => (
                <article key={card.id} className="zy-create-card">
                  <div className="zy-create-card-top">
                    <h2>
                      #{card.index} {card.title}
                    </h2>
                    <span>{copy.noEdits}</span>
                  </div>
                  <p>{card.summary}</p>
                  <div className="zy-create-card-actions">
                    {card.kind === "cut" || card.href.includes("/studio/edit") ? (
                      <button type="button" onClick={() => setTab("edit")}>
                        {copy.openEditor}
                      </button>
                    ) : (
                      <Link href={card.href}>{copy.open}</Link>
                    )}
                  </div>
                </article>
              ))}
              {loading ? <p className="zy-create-muted">{copy.working}…</p> : null}
              {error ? <p className="zy-create-error">{error}</p> : null}
            </div>
          ) : null}

          {tab !== "edit" && view === "overview" && loading && !hasCanvasItems ? (
            <div className="zy-create-empty">
              <span className="zy-create-empty-icon" aria-hidden="true">
                <Sparkles size={28} />
              </span>
              <p>{copy.working}…</p>
            </div>
          ) : null}

          {tab === "edit" ? null : (
          <form className="zy-create-composer" onSubmit={onSubmit}>
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder={copy.placeholder}
              rows={2}
            />
            {attachments.length > 0 ? (
              <div className="zy-create-files">
                {attachments.map((file) => (
                  <span key={file.id}>{file.name}</span>
                ))}
              </div>
            ) : null}
            <div className="zy-create-meters">
              <span>
                <ImageIcon size={13} />
                {copy.images} {attachments.length}/30
              </span>
              <span>
                <Clapperboard size={13} />
                {copy.videos} {videoSrc ? 1 : 0}/10
              </span>
            </div>
            <div className="zy-create-composer-bar">
              <div className="zy-create-chips">
                <button type="button" onClick={() => fileRef.current?.click()} aria-label={copy.attach}>
                  <Paperclip size={14} />
                </button>
                <span>{copy.duration}</span>
                <span>{copy.landscape}</span>
                <span>{videoModel.name}</span>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                hidden
                multiple
                onChange={(event) => {
                  void onFiles(event.target.files);
                  event.target.value = "";
                }}
              />
              {loading ? (
                <button type="button" className="zy-create-generate" aria-label={copy.stop} onClick={() => abortRef.current?.abort()}>
                  <Square size={12} />
                  {copy.stop}
                </button>
              ) : (
                <button type="submit" className="zy-create-generate" disabled={!canSend}>
                  {copy.send}
                  <Sparkles size={14} />
                </button>
              )}
            </div>
          </form>
          )}
        </section>
      </div>
    </div>
  );
}
