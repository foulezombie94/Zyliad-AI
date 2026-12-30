"use client";

import {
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
  Clapperboard,
  FileText,
  ImageIcon,
  ImagePlus,
  Paperclip,
  Square,
  UserRound,
  WandSparkles,
  X,
} from "lucide-react";
import { ThemeSelect } from "@/components/ThemeSelect";
import { useLanguage } from "@/components/LanguageProvider";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { apiWhenReady } from "@/lib/apiWhenReady";
import { fileToBase64 } from "@/lib/file";
import type { MeResponse } from "@/lib/types";
import {
  DEFAULT_PIPELINE,
  PIPELINE_MODELS,
  pipelineModel,
  readStoredPipeline,
  readStoredStrategy,
  resolveAutoPipeline,
  type PipelineSelection,
} from "@/lib/pipeline-models";
import { readStoredTheme, storeTheme, type ThemeId } from "@/lib/themes";
import { cn } from "@/lib/utils";

export type AskModeId = "auto" | "story" | "character" | "production" | "edit" | "content";

export type AskAttachment = {
  id: string;
  name: string;
  type: string;
  size: number;
  previewUrl?: string;
  base64?: string;
  text?: string;
};

const MAX_FILES = 6;

function AskPlusIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
      <path
        d="M8 3.1v9.8M3.1 8h9.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}


async function fileToAttachment(file: File): Promise<AskAttachment> {
  const attachment: AskAttachment = {
    id: crypto.randomUUID(),
    name: file.name,
    type: file.type || "application/octet-stream",
    size: file.size,
  };
  if (file.type.startsWith("image/")) {
    attachment.previewUrl = URL.createObjectURL(file);
    try {
      const encoded = await fileToBase64(file);
      attachment.base64 = encoded.base64;
      attachment.type = encoded.mime;
    } catch {
      undefined;
    }
  }
  if (file.type.startsWith("text/") || /\.(txt|md|json|csv)$/i.test(file.name)) {
    attachment.text = (await file.text()).slice(0, 4000);
  }
  return attachment;
}

export function AskComposer({
  value,
  onChange,
  onSend,
  onStop,
  onOpenCharacterDialog,
  loading,
  suggestions,
  initialMode,
  initialAttachments,
  initialVideoModel,
  autoSend = false,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: (payload: {
    text: string;
    pipeline: PipelineSelection;
    mode: AskModeId;
    attachments: AskAttachment[];
    theme?: ThemeId;
  }) => void;
  onStop: () => void;
  onOpenCharacterDialog?: (mode: "full" | "simple") => void;
  loading: boolean;
  suggestions: string[];
  /** Mode handed over by the studio home composer. */
  initialMode?: AskModeId;
  /** Attachments handed over by the studio home composer. */
  initialAttachments?: AskAttachment[];
  /** Video model handed over by the studio home composer. */
  initialVideoModel?: string;
  /** Send the handed-over prompt as soon as the pipeline is resolved. */
  autoSend?: boolean;
}) {
  const { locale, t } = useLanguage();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const autoSentRef = useRef(false);
  const [pipeline, setPipeline] = useState<PipelineSelection>(DEFAULT_PIPELINE);
  const [pipelineReady, setPipelineReady] = useState(false);
  const [mode, setMode] = useState<AskModeId>(initialMode ?? "auto");
  const [attachments, setAttachments] = useState<AskAttachment[]>(initialAttachments ?? []);
  const [theme, setTheme] = useState<ThemeId>(() =>
    typeof window === "undefined" ? "realistic" : readStoredTheme(),
  );
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const storedStrategy = readStoredStrategy();
    const applyHomeVideo = (selection: PipelineSelection): PipelineSelection => {
      if (initialVideoModel && PIPELINE_MODELS.video.some((item) => item.id === initialVideoModel)) {
        return { ...selection, video: initialVideoModel };
      }
      return selection;
    };
    apiWhenReady<MeResponse>("/v1/me")
      .then((profile) => {
        if (storedStrategy === "manual") {
          setPipeline(applyHomeVideo(readStoredPipeline()));
        } else {
          setPipeline(applyHomeVideo(resolveAutoPipeline(storedStrategy, profile.credits)));
        }
      })
      .catch(() => {
        if (storedStrategy === "manual") setPipeline(applyHomeVideo(readStoredPipeline()));
        else setPipeline(applyHomeVideo(resolveAutoPipeline(storedStrategy, null)));
      })
      .finally(() => setPipelineReady(true));
  }, [initialVideoModel]);

  // Hand-off from the studio home composer: send once mode, attachment and pipeline are ready.
  useEffect(() => {
    if (!autoSend || !pipelineReady || autoSentRef.current) return;
    if (!value.trim() && attachments.length === 0) return;
    autoSentRef.current = true;
    onSend({ text: value, pipeline, mode, attachments, theme });
    // Clear the handed-over context once the request has been sent.
    queueMicrotask(() => {
      setAttachments([]);
      setMode("auto");
    });
  }, [autoSend, pipelineReady, value, attachments, mode, pipeline, theme, onSend]);

  useEffect(() => {
    const field = inputRef.current;
    if (!field) return;
    const isShort = window.matchMedia("(max-height: 460px)").matches;
    const minH = isShort ? 36 : 44;
    const maxH = isShort ? 84 : 168;
    field.style.height = "0px";
    field.style.height = `${Math.min(Math.max(field.scrollHeight, minH), maxH)}px`;
  }, [value]);

  useEffect(() => {
    return () => {
      attachments.forEach((file) => {
        if (file.previewUrl) URL.revokeObjectURL(file.previewUrl);
      });
    };
  }, [attachments]);

  const selectedVideo = pipelineModel("video", pipeline.video);
  const canSend = !loading && (value.trim().length > 0 || attachments.length > 0);

  const modes: Array<{ id: AskModeId; label: string; icon: typeof WandSparkles }> = [
    { id: "story", label: t.askChipStory, icon: FileText },
    { id: "character", label: t.askChipCharacter, icon: UserRound },
    { id: "production", label: t.askModeProduction, icon: WandSparkles },
    { id: "edit", label: t.askModeEdit, icon: Clapperboard },
    { id: "content", label: t.askModeContent, icon: ImageIcon },
  ];

  async function addFiles(fileList: FileList | File[]) {
    const incoming = Array.from(fileList).slice(0, MAX_FILES - attachments.length);
    if (!incoming.length) return;
    const next = await Promise.all(incoming.map(fileToAttachment));
    setAttachments((current) => [...current, ...next].slice(0, MAX_FILES));
  }

  function removeAttachment(id: string) {
    setAttachments((current) => {
      const target = current.find((file) => file.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return current.filter((file) => file.id !== id);
    });
  }

  function submit() {
    if (!canSend) return;
    onSend({ text: value, pipeline, mode, attachments, theme });
    setAttachments([]);
    setMode("auto");
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    submit();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  function onDrop(event: DragEvent<HTMLFormElement>) {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files.length) void addFiles(event.dataTransfer.files);
  }

  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const files = Array.from(event.clipboardData.files);
    if (files.length) {
      event.preventDefault();
      void addFiles(files);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      onDragEnter={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node)) return;
        setDragging(false);
      }}
      onDrop={onDrop}
      className="mx-auto flex w-full max-w-3xl flex-col gap-2 sm:gap-3 [@media(max-height:460px)]:gap-1.5"
    >
      {suggestions.length > 0 ? (
        <div className="flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] sm:flex-wrap sm:gap-2 sm:overflow-visible sm:pb-0 [&::-webkit-scrollbar]:hidden">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => onChange(suggestion)}
              className="shrink-0 whitespace-nowrap rounded-full bg-[#f8f9f4] px-3 py-1.5 text-xs text-[#55564f] ring-1 ring-[#1c1c19]/[0.08] transition-colors hover:text-[#1c1c19] sm:py-1"
            >
              {suggestion}
            </button>
          ))}
        </div>
      ) : null}

      <div
        className={cn(
          "rounded-[20px] bg-[#f8f9f4] p-2.5 ring-1 ring-[#1c1c19]/[0.08] focus-within:ring-[#0b83e6]/40 sm:rounded-[22px] sm:p-3 [@media(max-height:460px)]:rounded-2xl [@media(max-height:460px)]:p-2",
          dragging && "ring-[#1c1c19]",
        )}
      >
        {dragging ? (
          <p className="mb-2 px-1 text-xs text-[#55750a]">{t.askDropFiles}</p>
        ) : null}

        {attachments.length > 0 ? (
          <div className="mb-2 flex flex-nowrap gap-2 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] sm:flex-wrap sm:overflow-visible sm:pb-0 [&::-webkit-scrollbar]:hidden" aria-live="polite">
            {attachments.map((file) => (
              <div
                key={file.id}
                className="flex max-w-[180px] shrink-0 items-center gap-2 rounded-xl bg-[#ffffff] px-2 py-1.5 ring-1 ring-[#1c1c19]/[0.08] sm:max-w-[220px]"
              >
                {file.previewUrl ? (
                  <img src={file.previewUrl} alt="" className="size-8 shrink-0 rounded-md object-cover" />
                ) : (
                  <span className="grid size-8 shrink-0 place-items-center rounded-md bg-[#1c1c19]/[0.04] text-[#6b6c66]">
                    <Paperclip size={14} />
                  </span>
                )}
                <span className="min-w-0 flex-1 truncate text-xs text-[#1c1c19]">{file.name}</span>
                <button
                  type="button"
                  aria-label={t.askRemoveFile}
                  onClick={() => removeAttachment(file.id)}
                  className="grid size-6 shrink-0 place-items-center rounded-md text-[#6b6c66] hover:bg-[#1c1c19]/[0.06] hover:text-[#1c1c19]"
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        ) : null}

        {mode !== "auto" ? (
          <div className="mb-1.5 sm:mb-2">
            <button
              type="button"
              onClick={() => setMode("auto")}
              className="inline-flex items-center gap-1 rounded-full bg-[#eaf3c4] px-2.5 py-1 text-[11px] text-[#55750a]"
            >
              {modes.find((item) => item.id === mode)?.label}
              <X size={11} />
            </button>
          </div>
        ) : null}

        <Textarea
          ref={inputRef}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          placeholder={t.askPlaceholder}
          rows={1}
          className="min-h-[44px] max-h-[168px] w-full resize-none rounded-none border-0 bg-transparent px-1 py-1 text-[16px] leading-6 text-[#1c1c19] shadow-none outline-none placeholder:text-[#86877f] focus-visible:border-0 focus-visible:ring-0 sm:min-h-[52px] sm:text-[15px] dark:bg-transparent [@media(max-height:460px)]:min-h-[36px] [@media(max-height:460px)]:max-h-[84px] [@media(max-height:460px)]:py-0.5 [@media(max-height:460px)]:leading-5"
        />

        <div className="mt-1.5 flex items-center justify-between gap-1.5 sm:mt-2 sm:gap-2 [@media(max-height:460px)]:mt-1">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <input
              ref={fileRef}
              type="file"
              hidden
              multiple
              accept="image/*,video/*,.txt,.md,.json,.csv,.pdf"
              onChange={(event) => {
                if (event.target.files) void addFiles(event.target.files);
                event.target.value = "";
              }}
            />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={t.askAdd}
                  className="grid size-8 shrink-0 place-items-center rounded-full bg-[#1c1c19]/[0.045] text-[#1c1c19] ring-1 ring-[#1c1c19]/[0.08] transition-colors hover:bg-[#1c1c19]/[0.08] hover:text-[#1c1c19]"
                >
                  <AskPlusIcon className="size-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                side="top"
                align="start"
                sideOffset={8}
                collisionPadding={12}
                className="max-h-[min(52vh,320px)] w-[min(216px,calc(100vw-1.5rem))] overflow-y-auto overscroll-contain rounded-2xl border-[#1c1c19]/10 bg-[#ffffff] p-1 text-[#3f403b] shadow-[0_18px_40px_rgba(0,0,0,0.5)] supports-[height:100dvh]:max-h-[min(52dvh,320px)] sm:max-h-[68dvh] sm:w-60 sm:p-1.5"
              >
                <DropdownMenuLabel className="px-2 py-1 text-[10px] text-[#6b6c66] sm:py-1.5 sm:text-[11px]">
                  {t.askAdd}
                </DropdownMenuLabel>
                <DropdownMenuItem
                  onClick={() => fileRef.current?.click()}
                  className="gap-2 rounded-xl px-2 py-1.5 sm:gap-2.5 sm:py-2"
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#1c1c19]/[0.05] text-[#1c1c19] sm:size-8">
                    <Paperclip size={13} className="sm:size-[14px]" />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-xs text-[#1c1c19] sm:text-sm">{t.askAddFiles}</span>
                    <span className="truncate text-[10px] text-[#6b6c66] sm:text-[11px]">{t.askAddFilesHint}</span>
                  </span>
                </DropdownMenuItem>
                {onOpenCharacterDialog ? (
                  <DropdownMenuItem
                    onClick={() => onOpenCharacterDialog("simple")}
                    className="gap-2 rounded-xl px-2 py-1.5 sm:gap-2.5 sm:py-2"
                  >
                    <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#eaf3c4] text-[#55750a] sm:size-8">
                      <ImagePlus size={13} className="sm:size-[14px]" />
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-xs text-[#1c1c19] sm:text-sm">
                        {locale === "en" ? "Add character" : "Ajouter sans IA"}
                      </span>
                      <span className="truncate text-[10px] text-[#6b6c66] sm:text-[11px]">
                        {locale === "en"
                          ? "Name, photo & description"
                          : "Nom, photo et description"}
                      </span>
                    </span>
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuSeparator className="bg-[#1c1c19]/10" />
                <DropdownMenuLabel className="px-2 py-1 text-[10px] text-[#6b6c66] sm:py-1.5 sm:text-[11px]">
                  {t.askModes}
                </DropdownMenuLabel>
                {modes.map((item) => {
                  const Icon = item.icon;
                  return (
                    <DropdownMenuItem
                      key={item.id}
                      onClick={() => {
                        if (item.id === "character" && onOpenCharacterDialog) {
                          onOpenCharacterDialog("full");
                          return;
                        }
                        setMode(item.id);
                      }}
                      className="gap-2 rounded-xl px-2 py-1.5 text-xs sm:gap-2.5 sm:py-2 sm:text-sm"
                    >
                      <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#1c1c19]/[0.05] text-[#1c1c19] sm:size-8">
                        <Icon size={13} className="sm:size-[14px]" />
                      </span>
                      {item.label}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>

            <ThemeSelect
              value={theme}
              onChange={(id) => {
                setTheme(id);
                storeTheme(id);
              }}
            />
          </div>

          {loading ? (
            <Button
              type="button"
              variant="secondary"
              size="icon"
              className="size-9 shrink-0 rounded-full [@media(max-height:460px)]:size-8"
              onClick={onStop}
              aria-label={t.askStop}
            >
              <Square size={12} />
            </Button>
          ) : (
            <Button
              type="submit"
              variant="brand"
              size="icon"
              className="size-9 shrink-0 rounded-full [@media(max-height:460px)]:size-8"
              disabled={!canSend}
              aria-label={t.askSend}
            >
              <ArrowUp size={16} />
            </Button>
          )}
        </div>
      </div>
      <p className="truncate px-1 text-center text-[10px] leading-4 text-[#6b6c66] sm:whitespace-normal sm:text-left sm:text-[11px] [@media(max-height:460px)]:hidden">
        {pipelineModel("llm", pipeline.llm).name} · {pipelineModel("image", pipeline.image).name} · {selectedVideo.name} · {pipelineModel("audio", pipeline.audio).name} · {pipelineModel("subtitle", pipeline.subtitle).name}
      </p>
    </form>
  );
}
