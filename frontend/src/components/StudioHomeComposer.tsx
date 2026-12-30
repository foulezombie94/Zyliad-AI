"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Box, Check, ChevronDown, ExternalLink, ImagePlus, Plus, RefreshCw, Search, X } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { PipelineModelMark } from "@/components/PipelineModelMark";
import { CreateProjectDialog, PROJECT_DIALOG_COPY } from "@/components/ProjectDialogs";
import { workspaceProjectHref } from "@/components/workspace/workspaceNav";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { writeEditorHandoff } from "@/lib/editor/handoff";
import { fileToBase64 } from "@/lib/file";
import { writeHomeDraft } from "@/lib/homeDraft";
import { writeVideoPhotoRaw } from "@/lib/videoPhoto";
import { DEFAULT_PIPELINE, PIPELINE_MODELS, pipelineModel } from "@/lib/pipeline-models";
import type { Project } from "@/lib/types";

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

type HomeComposerMode = "story" | "edit";

const COMPOSER_MODES: HomeComposerMode[] = ["story", "edit"];

const COMPOSER_COPY = {
  fr: {
    composerLabel: "Décrire le plan",
    addImage: "Ajouter une image de référence",
    replaceImage: "Remplacer l’image",
    removeImage: "Retirer l’image",
    dropHint: "Déposez votre image pour la joindre.",
    imageError: "Choisissez une image JPG, PNG, WebP ou GIF de 12 Mo maximum.",
    send: "Lancer",
    switchLabel: "Type de création",
    modes: {
      story: { label: "Créer", hint: "Écrire un récit ou un scénario" },
      edit: { label: "Modifier", hint: "Monter et retoucher un film" },
    },
    referenceChip: "Référence",
    selectProject: "Sélectionner un projet",
    noProject: "Nouveau projet",
    searchProject: "Rechercher un projet",
    allProjects: "Tous les projets",
    openProject: "Ouvrir le projet",
    noMatch: "Aucun projet ne correspond.",
    emptyProjects: "Aucun projet pour le moment.",
    projectsLoading: "Chargement des projets",
    projectsUnavailable: "Projets indisponibles",
    retry: "Réessayer",
    status: {
      draft: "Brouillon",
      generating: "En cours",
      ready: "Prêt",
      failed: "Échec",
    },
    modelMenu: "Modèle vidéo",
    credits: "crédits",
    placeholders: {
      story: "Décrivez le plan : sujet, décor, lumière et mouvement de caméra…",
      edit: "Décrivez le plan à modifier : coupe, rythme ou sous-titre…",
    },
  },
  en: {
    composerLabel: "Describe the shot",
    addImage: "Add a reference image",
    replaceImage: "Replace image",
    removeImage: "Remove image",
    dropHint: "Drop your image to attach it.",
    imageError: "Choose a JPG, PNG, WebP or GIF image up to 12 MB.",
    send: "Create",
    switchLabel: "Creation type",
    modes: {
      story: { label: "Create", hint: "Write a story or a script" },
      edit: { label: "Edit", hint: "Edit and polish a film" },
    },
    referenceChip: "Reference",
    selectProject: "Select project",
    noProject: "New project",
    searchProject: "Search projects",
    allProjects: "All projects",
    openProject: "Open project",
    noMatch: "No matching project.",
    emptyProjects: "No projects yet.",
    projectsLoading: "Loading projects",
    projectsUnavailable: "Projects unavailable",
    retry: "Retry",
    status: {
      draft: "Draft",
      generating: "Generating",
      ready: "Ready",
      failed: "Failed",
    },
    modelMenu: "Video model",
    credits: "credits",
    placeholders: {
      story: "Describe the shot: subject, setting, light and camera move…",
      edit: "Describe the shot to change: cut, pacing or subtitle…",
    },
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

function resolutionSummary(modelId: string) {
  const resolutions = pipelineModel("video", modelId).resolutions;
  if (!resolutions?.length) return null;
  if (resolutions.length === 1) return resolutions[0];
  return `${resolutions[0]}–${resolutions[resolutions.length - 1]}`;
}

function MistralSendIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className="zy-home-send-icon"
    >
      <path d="M10 0h4v4h-4V0ZM6 4h4v4H6V4ZM14 4h4v4h-4V4ZM2 8h4v4H2V8ZM10 8h4v4h-4V8ZM18 8h4v4h-4V8ZM10 12h4v4h-4v-4ZM10 16h4v4h-4v-4ZM10 20h4v4h-4v-4Z" />
    </svg>
  );
}

export function StudioHomeComposer({
  projects,
  projectsStatus,
  onRetryProjects,
  idea,
}: {
  projects: Project[];
  projectsStatus: "loading" | "ready" | "error";
  onRetryProjects: () => void;
  idea: { text: string; nonce: number } | null;
}) {
  const router = useRouter();
  const { locale } = useLanguage();
  const isEn = locale === "en";
  const copy = COMPOSER_COPY[isEn ? "en" : "fr"];
  const modeName = useId();

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const segRef = useRef<HTMLFieldSetElement>(null);
  const [prompt, setPrompt] = useState("");
  const [mode, setMode] = useState<HomeComposerMode>("story");
  const [selectedModelId, setSelectedModelId] = useState<string>(DEFAULT_PIPELINE.video);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [projectQuery, setProjectQuery] = useState("");
  const [creatingProject, setCreatingProject] = useState(false);
  const [reference, setReference] = useState<ReferenceImage | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!idea) return;
    setPrompt(idea.text);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  }, [idea]);

  useEffect(() => {
    const field = textareaRef.current;
    if (!field) return;
    field.style.height = "0px";
    field.style.height = `${Math.min(Math.max(field.scrollHeight, 48), 200)}px`;
  }, [prompt]);

  useEffect(() => {
    const url = reference?.previewUrl;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [reference]);

  useEffect(() => {
    const root = segRef.current;
    if (!root) return;

    const syncIndicator = () => {
      const active = root.querySelector<HTMLElement>(".zy-home-seg-item[data-active='true']");
      if (!active) return;
      root.style.setProperty("--seg-x", `${active.offsetLeft}px`);
      root.style.setProperty("--seg-w", `${active.offsetWidth}px`);
    };

    syncIndicator();
    const observer = new ResizeObserver(syncIndicator);
    observer.observe(root);
    return () => observer.disconnect();
  }, [mode, locale]);

  const canSend = !sending && (prompt.trim().length > 0 || Boolean(reference));
  const selectedModel = pipelineModel("video", selectedModelId);
  const selectedProject = projects.find((project) => project.id === selectedProjectId) ?? null;
  const capability = resolutionSummary(selectedModel.id);
  const projectChipLabel =
    projectsStatus === "error"
      ? copy.projectsUnavailable
      : selectedProject
        ? selectedProject.title
        : copy.selectProject;
  const visibleProjects = projects.filter((project) =>
    project.title.toLowerCase().includes(projectQuery.trim().toLowerCase()),
  );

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

  async function submit() {
    const text = prompt.trim();
    if (sending || (!text && !reference)) return;
    if (mode === "edit") {
      writeEditorHandoff({
        prompt: text || (isEn ? "Edit the attached reference" : "Modifier à partir de la référence jointe"),
        reply: "",
        image: reference
          ? { name: reference.name, mime: reference.type, base64: reference.base64 }
          : null,
      });
      const query = selectedProjectId ? `?project=${encodeURIComponent(selectedProjectId)}` : "";
      router.push(`/studio/edit${query}`);
      return;
    }

    writeHomeDraft({
      text,
      mode,
      model: selectedModelId,
      projectId: selectedProjectId,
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

    const params = new URLSearchParams();
    if (text) params.set("prompt", text);
    if (selectedModelId) params.set("model", selectedModelId);
    if (selectedProjectId) params.set("project", selectedProjectId);
    if (reference) {
      try {
        await writeVideoPhotoRaw(
          JSON.stringify({
            base64: reference.base64,
            mime: reference.type,
            name: reference.name,
          }),
        );
        params.set("photo", "1");
      } catch {
        // Production still opens with the prompt if the reference cannot be stored.
      }
    }
    const query = params.toString();
    setSending(true);
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduceMotion) {
      await new Promise((resolve) => window.setTimeout(resolve, 320));
    }
    router.push(query ? `/studio/create?send=1&${query}` : "/studio/create?send=1");
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit();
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
    <>
    <form
      onSubmit={onSubmit}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      aria-label={copy.composerLabel}
      className="zy-home-composer-form"
      data-sending={sending ? "true" : undefined}
    >
      <div className="zy-home-composer-shell" data-dragging={dragging ? "true" : undefined}>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="zy-home-sr"
          tabIndex={-1}
          onChange={(event) => {
            const file = event.target.files?.[0] ?? null;
            event.target.value = "";
            if (file) void addImage(file);
          }}
        />

        <div className="zy-home-prompt-well">
          <div className="zy-home-attach-row">
            {reference ? (
              <div className="zy-home-preview">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={reference.previewUrl}
                  alt={reference.name}
                  className="zy-home-preview-thumb"
                />
                <span className="zy-home-preview-name">{reference.name}</span>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="zy-home-text-btn zy-home-focus"
                >
                  {copy.replaceImage}
                </button>
                <button
                  type="button"
                  onClick={removeImage}
                  aria-label={copy.removeImage}
                  className="zy-home-icon-btn zy-home-focus"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                aria-label={copy.addImage}
                className="zy-home-attach zy-home-focus"
              >
                <ImagePlus size={16} strokeWidth={2} />
              </button>
            )}
          </div>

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
            placeholder={dragging ? copy.dropHint : copy.placeholders[mode]}
            rows={2}
            enterKeyHint="send"
            className="zy-home-textarea"
          />
        </div>

        <div className="zy-home-action-rail">
          <div className="zy-home-action-start">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label={copy.addImage}
              className="zy-home-plus zy-home-focus"
            >
              <Plus size={16} strokeWidth={2} />
            </button>
            <fieldset ref={segRef} className="zy-home-seg" data-mode={mode}>
              <legend className="sr-only">{copy.switchLabel}</legend>
              {COMPOSER_MODES.map((id) => (
                <label
                  key={id}
                  title={copy.modes[id].hint}
                  className="zy-home-seg-item"
                  data-active={mode === id ? "true" : undefined}
                >
                  <input
                    className="zy-home-sr"
                    type="radio"
                    name={modeName}
                    value={id}
                    checked={mode === id}
                    onChange={() => setMode(id)}
                  />
                  {copy.modes[id].label}
                </label>
              ))}
            </fieldset>
          </div>

          <div className="zy-home-action-end">
            <button
              type="submit"
              disabled={!canSend}
              data-ready={canSend ? "true" : "false"}
              aria-label={copy.send}
              className="zy-home-send zy-home-focus"
            >
              <MistralSendIcon />
            </button>
          </div>
        </div>
      </div>

      <div className="zy-home-below-bar">
        <Popover
          open={projectMenuOpen}
          onOpenChange={(open) => {
            setProjectMenuOpen(open);
            if (!open) setProjectQuery("");
          }}
        >
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`${copy.selectProject} : ${projectChipLabel}`}
              data-error={projectsStatus === "error" ? "true" : undefined}
              className="zy-home-below-item zy-home-focus"
            >
              <Box size={15} strokeWidth={1.8} className="shrink-0" />
              <span className="max-w-[220px] truncate">{projectChipLabel}</span>
              <ChevronDown size={14} className="shrink-0 opacity-70" />
            </button>
          </PopoverTrigger>
          <PopoverContent
            side="bottom"
            align="start"
            sideOffset={8}
            collisionPadding={12}
            className="zy-project-picker"
          >
            <label className="zy-project-picker-search">
              <Search size={14} aria-hidden="true" />
              <span className="sr-only">{copy.searchProject}</span>
              <input
                value={projectQuery}
                onChange={(event) => setProjectQuery(event.target.value)}
                placeholder={copy.searchProject}
              />
            </label>

            <button
              type="button"
              className="zy-project-picker-create"
              onClick={() => {
                setProjectMenuOpen(false);
                setCreatingProject(true);
              }}
            >
              <Plus size={14} />
              {copy.noProject}
            </button>

            <div className="zy-project-picker-list">
              {projectsStatus === "loading" ? (
                <p className="zy-project-picker-hint">{copy.projectsLoading}</p>
              ) : null}
              {projectsStatus === "error" ? (
                <button type="button" className="zy-project-picker-row" onClick={() => onRetryProjects()}>
                  <RefreshCw size={14} />
                  <span>{copy.retry}</span>
                </button>
              ) : null}
              {projectsStatus === "ready" && projects.length === 0 ? (
                <p className="zy-project-picker-hint">{copy.emptyProjects}</p>
              ) : null}
              {projectsStatus === "ready" && projects.length > 0 && visibleProjects.length === 0 ? (
                <p className="zy-project-picker-hint">{copy.noMatch}</p>
              ) : null}
              {visibleProjects.map((project) => (
                <div
                  key={project.id}
                  className="zy-project-picker-row"
                  data-active={selectedProjectId === project.id ? "true" : undefined}
                >
                  <button
                    type="button"
                    className="zy-project-picker-select"
                    onClick={() => {
                      setSelectedProjectId(project.id);
                      setProjectMenuOpen(false);
                    }}
                  >
                    <span className="zy-project-picker-copy">
                      <span className="zy-project-picker-title">{project.title}</span>
                      <span className="zy-project-picker-meta">{copy.status[project.status]}</span>
                    </span>
                    {selectedProjectId === project.id ? <Check size={14} /> : null}
                  </button>
                  <Link
                    href={workspaceProjectHref(project.id)}
                    className="zy-project-picker-open"
                    aria-label={`${copy.openProject} : ${project.title}`}
                    title={copy.openProject}
                    onClick={() => setProjectMenuOpen(false)}
                  >
                    <ExternalLink size={14} aria-hidden="true" />
                  </Link>
                </div>
              ))}
            </div>

            <button
              type="button"
              className="zy-project-picker-all"
              onClick={() => router.push("/studio/projects")}
            >
              {copy.allProjects}
            </button>
          </PopoverContent>
        </Popover>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`${copy.modelMenu} : ${selectedModel.name}${capability ? `, ${capability}` : ""}`}
              className="zy-home-below-item zy-home-focus"
            >
              <span className="max-w-[180px] truncate">{selectedModel.name}</span>
              <ChevronDown size={14} className="shrink-0 opacity-70" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="bottom"
            align="end"
            sideOffset={6}
            collisionPadding={12}
            className="zy-home-menu max-h-[min(360px,70vh)] w-[300px] max-w-[calc(100vw-24px)] overflow-y-auto rounded-2xl p-1.5"
          >
            <DropdownMenuLabel className="zy-home-menu-label px-2.5 py-1.5 text-[13px] font-medium">
              {copy.modelMenu}
            </DropdownMenuLabel>
            {PIPELINE_MODELS.video.map((item) => {
              const itemCapability = resolutionSummary(item.id);
              return (
                <DropdownMenuItem
                  key={item.id}
                  onSelect={() => setSelectedModelId(item.id)}
                  aria-current={selectedModelId === item.id ? "true" : undefined}
                  className="zy-home-menu-item cursor-pointer gap-2.5 rounded-xl px-2.5 py-2 focus:outline-none"
                >
                  <PipelineModelMark model={item} className="size-5 shrink-0 rounded-md" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="zy-home-menu-title truncate text-[13px] leading-5 font-medium">{item.name}</span>
                    <span className="zy-home-menu-hint truncate text-[13px] leading-4">
                      {itemCapability ? `${itemCapability} · ` : ""}
                      {item.cost} {copy.credits}
                    </span>
                  </span>
                  {selectedModelId === item.id ? <Check size={14} className="zy-home-menu-check shrink-0" /> : null}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {imageError ? (
        <p id="home-image-error" role="alert" className="zy-home-danger mt-2 px-2 text-[13px]">
          {imageError}
        </p>
      ) : null}

    </form>
      <CreateProjectDialog
        open={creatingProject}
        copy={PROJECT_DIALOG_COPY[isEn ? "en" : "fr"]}
        onClose={() => setCreatingProject(false)}
        onCreated={(project) => {
          setSelectedProjectId(project.id);
          onRetryProjects();
        }}
      />
    </>
  );
}
