"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  ArrowUp,
  Check,
  ChevronDown,
  ImagePlus,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { MediaVisual } from "@/components/MediaVisual";
import { PipelineModelMark } from "@/components/PipelineModelMark";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api";
import { fileToBase64 } from "@/lib/file";
import { writeHomeDraft, type HomeDraftMode } from "@/lib/homeDraft";
import { DEFAULT_PIPELINE, pipelineModel } from "@/lib/pipeline-models";
import { visiblePrompt } from "@/lib/themes";
import type { Project } from "@/lib/types";

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

const MODE_IDS = ["auto", "story", "production", "edit", "content"] as const;

const LAUNCHED_CARDS = [
  { key: "series", href: "/studio/series", image: "/categories/series.jpg" },
  { key: "video", href: "/studio/video", image: "/categories/video.jpg" },
  { key: "characters", href: "/studio/characters", image: "/categories/characters.jpg" },
  { key: "edit", href: "/studio/edit", image: "/categories/edit.jpg" },
] as const;

const SECTION_TITLE = "zy-home-ink text-[20px] leading-7 font-semibold tracking-[-0.02em]";

const HOME_COPY = {
  fr: {
    heroBefore: "Que voulez-vous",
    heroAfter: "créer aujourd’hui ?",
    composerLabel: "Décrire votre création",
    placeholder: "Décrivez une vidéo, une histoire ou une image…",
    addImage: "Ajouter une image de référence",
    removeImage: "Retirer l’image",
    attach: "Joindre une image",
    closeMenu: "Fermer le menu",
    dropHint: "Déposez votre image pour la joindre.",
    imageError: "Choisissez une image JPG, PNG, WebP ou GIF de 12 Mo maximum.",
    send: "Envoyer à Ask Zyliad",
    modeMenu: "Mode",
    modes: {
      auto: { chip: "Ask Zyliad", label: "Auto", hint: "" },
      story: { chip: "Histoire", label: "Histoire", hint: "Écrire un récit ou un scénario" },
      production: { chip: "Production", label: "Production", hint: "Lancer une production complète" },
      edit: { chip: "Montage", label: "Montage", hint: "Monter et retoucher un film" },
      content: { chip: "Contenu", label: "Contenu", hint: "Créer pour les réseaux sociaux" },
    },
    modelsLink: "Modèles",
    charactersLink: "Personnages",
    poweredBy: "Générer avec",
    launchedTitle: "Nouveautés",
    launched: {
      series: "Lancer une série",
      video: "Créer une vidéo",
      characters: "Créer un personnage",
      edit: "Monter un film",
    },
    nextTitle: "Pour votre prochaine création",
    ideas: [
      {
        label: "Film court",
        prompt: "Écris un film court de 30 secondes sur une rencontre inattendue dans un train de nuit.",
      },
      {
        label: "Pub produit",
        prompt: "Crée une pub produit de 20 secondes pour un casque audio minimaliste.",
      },
      {
        label: "Clip social",
        prompt: "Crée un clip social vertical de 15 secondes pour le lancement d’une marque de thé.",
      },
      {
        label: "Micro-drama",
        prompt: "Écris un micro-drama en trois épisodes : deux voisins découvrent un secret commun.",
      },
      {
        label: "Explicatif",
        prompt: "Explique comment fonctionne un panneau solaire en 30 secondes.",
      },
    ],
    recentProjects: "Projets récents",
    projectsError: "Impossible de charger vos projets.",
    retry: "Réessayer",
  },
  en: {
    heroBefore: "What will you",
    heroAfter: "create today?",
    composerLabel: "Describe your creation",
    placeholder: "Describe a video, a story or an image…",
    addImage: "Add a reference image",
    removeImage: "Remove image",
    attach: "Attach an image",
    closeMenu: "Close menu",
    dropHint: "Drop your image to attach it.",
    imageError: "Choose a JPG, PNG, WebP or GIF image up to 12 MB.",
    send: "Send to Ask Zyliad",
    modeMenu: "Mode",
    modes: {
      auto: { chip: "Ask Zyliad", label: "Auto", hint: "" },
      story: { chip: "Story", label: "Story", hint: "Write a story or a script" },
      production: { chip: "Production", label: "Production", hint: "Launch a full production" },
      edit: { chip: "Edit", label: "Edit", hint: "Edit and polish a film" },
      content: { chip: "Content", label: "Content", hint: "Create for social networks" },
    },
    modelsLink: "Models",
    charactersLink: "Characters",
    poweredBy: "Generate with",
    launchedTitle: "Just launched",
    launched: {
      series: "Start a series",
      video: "Make a video",
      characters: "Create a character",
      edit: "Edit a film",
    },
    nextTitle: "For your next generation",
    ideas: [
      {
        label: "Short film",
        prompt: "Write a 30-second short film about an unexpected encounter on a night train.",
      },
      {
        label: "Product ad",
        prompt: "Create a 20-second product ad for minimalist over-ear headphones.",
      },
      {
        label: "Social clip",
        prompt: "Create a 15-second vertical social clip for a tea brand launch.",
      },
      {
        label: "Micro-drama",
        prompt: "Write a three-episode micro-drama: two neighbours discover a shared secret.",
      },
      {
        label: "Explainer",
        prompt: "Explain how a solar panel works in 30 seconds.",
      },
    ],
    recentProjects: "Recent projects",
    projectsError: "Couldn’t load your projects.",
    retry: "Retry",
  },
} as const;

type ReferenceImage = {
  id: string;
  name: string;
  type: string;
  size: number;
  base64: string;
  previewUrl: string;
};

export default function StudioPage() {
  const router = useRouter();
  const { locale } = useLanguage();
  const isEn = locale === "en";
  const copy = HOME_COPY[isEn ? "en" : "fr"];

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [prompt, setPrompt] = useState("");
  const [mode, setMode] = useState<HomeDraftMode>("auto");
  const [attachmentMenuOpen, setAttachmentMenuOpen] = useState(false);
  const [reference, setReference] = useState<ReferenceImage | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsError, setProjectsError] = useState(false);

  const loadProjects = useCallback(() => {
    api<Project[]>("/v1/projects")
      .then((list) => {
        setProjects(Array.isArray(list) ? list : []);
        setProjectsError(false);
      })
      .catch(() => setProjectsError(true));
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    const field = textareaRef.current;
    if (!field) return;
    field.style.height = "0px";
    field.style.height = `${Math.min(field.scrollHeight, 200)}px`;
  }, [prompt]);

  useEffect(() => {
    const url = reference?.previewUrl;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [reference]);

  const canSend = prompt.trim().length > 0 || Boolean(reference);
  const activeModeCopy = copy.modes[mode];
  const featuredModels = [
    pipelineModel("video", DEFAULT_PIPELINE.video),
    pipelineModel("image", DEFAULT_PIPELINE.image),
    pipelineModel("llm", DEFAULT_PIPELINE.llm),
  ];

  async function addImage(file: File | null | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.type === "image/svg+xml" || file.size > MAX_IMAGE_BYTES) {
      setImageError(copy.imageError);
      return;
    }
    try {
      const encoded = await fileToBase64(file);
      setReference({
        id: crypto.randomUUID(),
        name: file.name,
        type: encoded.mime,
        size: file.size,
        base64: encoded.base64,
        previewUrl: URL.createObjectURL(file),
      });
      setImageError(null);
    } catch {
      setImageError(copy.imageError);
    }
  }

  function removeImage() {
    setReference(null);
    setImageError(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  function applyIdea(text: string) {
    setPrompt(text);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  }

  function submit() {
    const text = prompt.trim();
    if (!text && !reference) return;
    const stored = writeHomeDraft({
      text,
      mode,
      attachment: reference
        ? {
            id: reference.id,
            name: reference.name,
            type: reference.type,
            size: reference.size,
            base64: reference.base64,
          }
        : null,
    });
    if (!stored) {
      if (text) {
        router.push(`/studio/ask?${new URLSearchParams({ q: text, mode, send: "1" }).toString()}`);
        return;
      }
      router.push("/studio/ask");
      return;
    }
    router.push("/studio/ask?send=1");
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submit();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const file = Array.from(event.clipboardData.files).find((item) => item.type.startsWith("image/"));
    if (file) {
      event.preventDefault();
      void addImage(file);
    }
  }

  function onDragOver(event: DragEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dragging) setDragging(true);
  }

  function onDragLeave(event: DragEvent<HTMLFormElement>) {
    if (event.currentTarget.contains(event.relatedTarget as Node)) return;
    setDragging(false);
  }

  function onDrop(event: DragEvent<HTMLFormElement>) {
    event.preventDefault();
    setDragging(false);
    const file = Array.from(event.dataTransfer.files).find((item) => item.type.startsWith("image/"));
    if (file) void addImage(file);
  }

  return (
    <div className="zy-home relative min-h-full overflow-hidden">
      <div
        aria-hidden="true"
        className="zy-home-aura pointer-events-none absolute inset-x-0 top-0 h-[620px]"
      />

      <div className="relative mx-auto w-full max-w-[1160px] px-6 pt-6 pb-16">
        <section className="mx-auto flex w-full flex-col items-center pt-10 sm:pt-[72px]">
          <h1 className="zy-home-ink flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-[24px] leading-[1.25] font-normal tracking-[-0.01em] sm:gap-x-2.5 sm:text-[36px] sm:leading-[1.14]">
            <span>{copy.heroBefore}</span>
            <span className="zy-home-hero-tile relative inline-flex h-[1.08em] w-[1.3em] shrink-0 items-center justify-center overflow-hidden rounded-[0.28em] align-middle">
              <Image
                src="/categories/video.jpg"
                alt=""
                fill
                sizes="56px"
                className="object-cover"
              />
            </span>
            <span>{copy.heroAfter}</span>
          </h1>

          <form
            onSubmit={onSubmit}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            aria-label={copy.composerLabel}
            className="mt-6 w-full max-w-[840px] sm:mt-[52px]"
          >
            <div
              className="zy-home-composer rounded-3xl p-4"
              data-dragging={dragging ? "true" : undefined}
            >
              <div className="flex items-start">
                {reference ? (
                  <div className="zy-home-preview relative h-14 w-[100px] shrink-0 overflow-hidden rounded-[10px]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={reference.previewUrl} alt={reference.name} className="size-full object-cover" />
                    <button
                      type="button"
                      onClick={removeImage}
                      aria-label={copy.removeImage}
                      title={copy.removeImage}
                      className="zy-home-focus absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-black/65 text-white transition-colors duration-150 ease-out hover:bg-black/85"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    aria-label={copy.addImage}
                    title={copy.addImage}
                    className="zy-home-tile zy-home-focus grid h-14 w-[100px] shrink-0 place-items-center rounded-[10px]"
                  >
                    <ImagePlus size={18} strokeWidth={1.9} />
                  </button>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  event.target.value = "";
                  if (file) void addImage(file);
                }}
              />

              <label htmlFor="home-prompt" className="sr-only">
                {copy.composerLabel}
              </label>
              <textarea
                id="home-prompt"
                ref={textareaRef}
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                onKeyDown={onKeyDown}
                onPaste={onPaste}
                placeholder={dragging ? copy.dropHint : copy.placeholder}
                rows={1}
                className="zy-home-textarea mt-3 block max-h-[200px] min-h-[48px] w-full resize-none overflow-y-auto px-0 py-0 text-base leading-6 outline-none"
              />

              <div className="mt-4 flex h-9 items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <DropdownMenu open={attachmentMenuOpen} onOpenChange={setAttachmentMenuOpen}>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label={attachmentMenuOpen ? copy.closeMenu : copy.attach}
                        title={attachmentMenuOpen ? copy.closeMenu : copy.attach}
                        className="zy-home-mode zy-home-focus grid size-9 shrink-0 place-items-center rounded-full"
                      >
                        {attachmentMenuOpen ? <X size={16} /> : <Plus size={17} />}
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      side="top"
                      align="start"
                      sideOffset={8}
                      collisionPadding={12}
                      className="zy-home-menu rounded-2xl p-1.5"
                    >
                      <DropdownMenuLabel className="zy-home-menu-label px-2.5 py-1.5 text-xs font-medium tracking-wider uppercase">
                        {copy.attach}
                      </DropdownMenuLabel>
                      <DropdownMenuItem
                        onSelect={() => fileRef.current?.click()}
                        className="zy-home-menu-item cursor-pointer gap-2 rounded-xl px-2.5 py-2 focus:outline-none"
                      >
                        <ImagePlus size={15} />
                        <span className="text-[13px] leading-5 font-medium">{copy.addImage}</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  {activeModeCopy.hint ? (
                    <span className="zy-home-muted hidden min-w-0 truncate text-[13px] leading-5 sm:inline">
                      {activeModeCopy.hint}
                    </span>
                  ) : null}
                </div>
                <div className="ml-auto flex shrink-0 items-center gap-1">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label={`${copy.modeMenu} : ${activeModeCopy.chip}`}
                        className="zy-home-mode zy-home-focus inline-flex h-9 min-w-0 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium"
                      >
                        <span className="max-w-[140px] truncate">{activeModeCopy.chip}</span>
                        <ChevronDown size={14} className="zy-home-muted shrink-0" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      side="top"
                      align="start"
                      sideOffset={8}
                      collisionPadding={12}
                      className="zy-home-menu w-[300px] max-w-[calc(100vw-24px)] rounded-2xl p-1.5"
                    >
                      <DropdownMenuLabel className="zy-home-menu-label px-2.5 py-1.5 text-xs font-medium tracking-wider uppercase">
                        {copy.modeMenu}
                      </DropdownMenuLabel>
                      {MODE_IDS.map((id) => {
                        const optionCopy = copy.modes[id];
                        return (
                          <DropdownMenuItem
                            key={id}
                            onSelect={() => setMode(id)}
                            aria-current={mode === id ? "true" : undefined}
                            className="zy-home-menu-item cursor-pointer gap-3 rounded-xl px-2.5 py-2 focus:outline-none"
                          >
                            <span className="flex min-w-0 flex-1 flex-col">
                              <span className="zy-home-menu-title truncate text-[13px] leading-5 font-medium">
                                {optionCopy.label}
                              </span>
                              {optionCopy.hint ? (
                                <span className="zy-home-menu-hint truncate text-xs leading-4">{optionCopy.hint}</span>
                              ) : null}
                            </span>
                            {mode === id ? (
                              <Check size={15} className="zy-home-menu-check shrink-0" />
                            ) : null}
                          </DropdownMenuItem>
                        );
                      })}
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <button
                    type="submit"
                    disabled={!canSend}
                    data-ready={canSend ? "true" : "false"}
                    aria-label={copy.send}
                    title={copy.send}
                    className="zy-home-send zy-home-focus grid size-9 shrink-0 place-items-center rounded-full"
                  >
                    <ArrowUp size={16} strokeWidth={2.2} />
                  </button>
                </div>
              </div>
            </div>
            {imageError ? (
              <p role="alert" className="zy-home-danger mt-2 px-2 text-[13px]">
                {imageError}
              </p>
            ) : null}
          </form>

          <div className="mt-3 flex w-full max-w-[840px] flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="-ml-2 flex items-center gap-0.5">
              <Link
                href="/studio/video"
                className="zy-home-link zy-home-focus inline-flex h-8 items-center rounded-full px-2 text-[13px] font-medium"
              >
                {copy.modelsLink}
              </Link>
              <Link
                href="/studio/characters"
                className="zy-home-link zy-home-focus inline-flex h-8 items-center rounded-full px-2 text-[13px] font-medium"
              >
                {copy.charactersLink}
              </Link>
            </div>
            <Link
              href="/studio/video"
              className="zy-home-generate zy-home-focus inline-flex h-8 items-center gap-2 rounded-full pr-1.5 pl-3 text-[13px] font-medium"
            >
              {copy.poweredBy}
              <span className="flex items-center -space-x-1">
                {featuredModels.map((model) => (
                  <PipelineModelMark
                    key={model.id}
                    model={model}
                    className="zy-home-model-ring size-5 rounded-md"
                  />
                ))}
              </span>
            </Link>
          </div>
        </section>

        <section className="mt-[52px]" aria-labelledby="home-launched-title">
          <h2 id="home-launched-title" className={SECTION_TITLE}>
            {copy.launchedTitle}
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-4 sm:gap-5">
            {LAUNCHED_CARDS.map((card) => (
              <Link
                key={card.key}
                href={card.href}
                className="group zy-home-focus block rounded-2xl"
              >
                <div className="zy-home-media relative aspect-[16/10] overflow-hidden rounded-2xl">
                  <Image
                    src={card.image}
                    alt=""
                    fill
                    sizes="(max-width: 640px) 50vw, 252px"
                    className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.025]"
                  />
                </div>
                <p className="zy-home-card-title mt-2.5 px-0.5 text-[13px] leading-5 font-medium sm:text-sm">
                  {copy.launched[card.key]}
                </p>
              </Link>
            ))}
          </div>
        </section>

        <section className="mt-10 sm:mt-12" aria-labelledby="home-next-title">
          <h2 id="home-next-title" className={SECTION_TITLE}>
            {copy.nextTitle}
          </h2>
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:pb-0 lg:grid-cols-5 [&::-webkit-scrollbar]:hidden">
            {copy.ideas.map((idea) => (
              <button
                key={idea.label}
                type="button"
                onClick={() => applyIdea(idea.prompt)}
                data-active={prompt.trim() === idea.prompt ? "true" : undefined}
                className="zy-home-idea zy-home-focus flex min-w-[160px] shrink-0 items-center rounded-2xl px-4 py-3 text-left text-[13px] leading-5 font-medium sm:min-w-0"
              >
                <span className="truncate">{idea.label}</span>
              </button>
            ))}
          </div>
        </section>

        {projects.length > 0 ? (
          <section className="mt-10 sm:mt-12" aria-labelledby="home-projects-title">
            <h2 id="home-projects-title" className={SECTION_TITLE}>
              {copy.recentProjects}
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {projects.slice(0, 3).map((project, index) => (
                <Link
                  key={project.id}
                  href={`/studio/projects/${project.id}`}
                  className="group zy-home-panel zy-home-focus block overflow-hidden rounded-2xl"
                >
                  <MediaVisual title={project.format} index={index} className="aspect-[16/9]" />
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="zy-home-ink truncate text-sm leading-5 font-medium">{project.title}</h3>
                      <span className="zy-home-status shrink-0 rounded-full px-2 py-0.5 text-xs leading-4 font-medium tracking-[0.04em] uppercase">
                        {project.status}
                      </span>
                    </div>
                    <p className="zy-home-muted mt-2 line-clamp-2 text-[13px] leading-5">
                      {visiblePrompt(project.prompt)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ) : projectsError ? (
          <section className="mt-10 sm:mt-12">
            <p className="zy-home-muted flex flex-wrap items-center gap-2 text-[13px]">
              {copy.projectsError}
              <button
                type="button"
                onClick={() => {
                  setProjectsError(false);
                  loadProjects();
                }}
                className="zy-home-spark zy-home-focus inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium transition-colors duration-150 ease-out hover:bg-[var(--home-surface-soft)]"
              >
                <RefreshCw size={12} />
                {copy.retry}
              </button>
            </p>
          </section>
        ) : null}
      </div>
    </div>
  );
}
