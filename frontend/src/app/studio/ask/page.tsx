"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { AskComposer, type AskAttachment, type AskModeId } from "@/components/AskComposer";
import { CharacterCreateDialog, type CharacterDraft } from "@/components/CharacterCreateDialog";
import { DEFAULT_PIPELINE, type PipelineSelection } from "@/lib/pipeline-models";
import { HOME_DRAFT_MODES, takeHomeDraft, type HomeDraftMode } from "@/lib/homeDraft";
import { readStoredTheme, type ThemeId } from "@/lib/themes";
import type { Character } from "@/lib/types";
import { useLanguage } from "@/components/LanguageProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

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

type HandoffDraft = {
  id: string;
  text: string;
  mode: AskModeId;
  attachments: AskAttachment[];
  autoSend: boolean;
};

function asHomeMode(value: string | null | undefined): HomeDraftMode | null {
  return HOME_DRAFT_MODES.includes(value as HomeDraftMode) ? (value as HomeDraftMode) : null;
}

/** Read the prompt written by the studio home composer, or the query-string fallback. */
function readHandoffDraft(): HandoffDraft | null {
  const stored = takeHomeDraft();
  const params = new URLSearchParams(window.location.search);
  const wantsSend = params.get("send") === "1";
  const queryText = (params.get("q") ?? "").trim();

  if (stored && (stored.text.trim().length > 0 || stored.attachment)) {
    const attachment = stored.attachment;
    return {
      id: crypto.randomUUID(),
      text: stored.text || queryText,
      mode: stored.mode,
      attachments: attachment
        ? [
            {
              id: attachment.id,
              name: attachment.name,
              type: attachment.type,
              size: attachment.size,
              base64: attachment.base64,
              previewUrl: attachment.base64
                ? attachment.base64.startsWith("data:")
                  ? attachment.base64
                  : `data:${attachment.type};base64,${attachment.base64}`
                : undefined,
            },
          ]
        : [],
      autoSend: wantsSend,
    };
  }

  if (queryText) {
    return {
      id: crypto.randomUUID(),
      text: queryText,
      mode: asHomeMode(params.get("mode")) ?? "auto",
      attachments: [],
      autoSend: wantsSend,
    };
  }
  return null;
}

export default function AskZyliadPage() {
  const { locale, t } = useLanguage();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [characterOpen, setCharacterOpen] = useState(false);
  const [characterMode, setCharacterMode] = useState<"full" | "simple">("full");
  const [handoff, setHandoff] = useState<HandoffDraft | null>(null);
  const bootedRef = useRef(false);
  const endRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    const draft = readHandoffDraft();
    if (window.location.search) {
      window.history.replaceState(null, "", window.location.pathname);
    }
    if (!draft) return;
    // Apply once the hydration commit is done so the server HTML stays untouched.
    queueMicrotask(() => {
      setHandoff(draft);
      setInput(draft.text);
    });
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function createCharacterFromAsk(draft: CharacterDraft) {
    const created = await api<Character>("/v1/characters", {
      method: "POST",
      body: JSON.stringify(draft),
    });
    const fr = locale !== "en";
    const images = draft.image_base64 ? [draft.image_base64] : undefined;
    setMessages((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        role: "user",
        content: `${draft.name}\n${draft.appearance}`,
        images,
      },
      {
        id: crypto.randomUUID(),
        role: "assistant",
        content: fr
          ? draft.source === "upload"
            ? `${created.name} est créé avec sa photo dans le casting.`
            : `${created.name} est enregistré dans le casting.`
          : draft.source === "upload"
            ? `${created.name} is created with its photo in the cast.`
            : `${created.name} is saved in the cast.`,
        tools: [
          {
            name: "create_character",
            label: fr ? "Personnage" : "Character",
            status: "done",
            summary:
              draft.source === "upload"
                ? fr
                  ? `${created.name} (photo importée)`
                  : `${created.name} (imported photo)`
                : created.name,
            href: "/studio/characters",
          },
        ],
        actions: [
          {
            label: fr ? "Ouvrir Personnages" : "Open Characters",
            href: "/studio/characters",
          },
        ],
      },
    ]);
  }

  async function send(payload: {
    text: string;
    pipeline: PipelineSelection;
    mode: AskModeId;
    attachments: AskAttachment[];
    theme?: ThemeId;
  }) {
    const content = payload.text.trim();
    if ((!content && payload.attachments.length === 0) || loading) return;
    const images = payload.attachments
      .map((file) => file.base64)
      .filter((url): url is string => Boolean(url));
    const nonImageNames = payload.attachments
      .filter((file) => !file.base64)
      .map((file) => file.name)
      .join(", ");
    const visible = [content, nonImageNames].filter(Boolean).join("\n");
    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: visible,
      images: images.length > 0 ? images : undefined,
    };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);
    setError(null);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const result = await api<AskResponse>("/v1/ask", {
        method: "POST",
        signal: controller.signal,
        body: JSON.stringify({
          locale,
          model: payload.pipeline.video,
          pipeline: payload.pipeline,
          mode: payload.mode,
          theme: payload.theme ?? readStoredTheme(),
          attachments: payload.attachments.map((file) => ({
            name: file.name,
            kind: file.type,
            text: file.text,
            image_base64: file.base64,
          })),
          messages: nextMessages.map((message) => ({
            role: message.role,
            content: message.content,
          })),
        }),
      });
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: result.reply,
          tools: result.tools,
          actions: result.actions,
        },
      ]);
      setSuggestions(result.suggestions);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setError(null);
      } else {
        setError(err instanceof Error ? err.message : "Erreur");
      }
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  }

  const starters = [
    t.askStarterStory,
    t.askStarterCharacter,
    t.askStarterFilms,
    t.askStarterCredits,
  ];

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[#ffffff]">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#1c1c19]/[0.06] px-3 py-2.5 sm:px-4 sm:py-3 md:px-6 [@media(max-height:460px)]:hidden">
        <div className="min-w-0">
          <p className="text-sm font-medium text-[#1c1c19]">{t.askTitle}</p>
          <p className="truncate text-xs text-[#6b6c66] sm:whitespace-normal">{t.askLead}</p>
        </div>
        <Badge
          variant="outline"
          className="shrink-0 whitespace-nowrap rounded-md border-[#1c1c19]/10 text-[10px] text-[#6b6c66] sm:text-xs"
        >
          {t.askAgent}
        </Badge>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-4 sm:py-6 md:px-6 [@media(max-height:460px)]:py-2">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 sm:gap-5 [@media(max-height:460px)]:gap-2.5">
          {messages.length === 0 ? (
            <div className="rounded-2xl bg-[#f8f9f4] px-4 py-5 ring-1 ring-[#1c1c19]/[0.08] sm:px-5 sm:py-8 [@media(max-height:460px)]:px-3.5 [@media(max-height:460px)]:py-3">
              <div className="flex items-start gap-3 sm:items-center [@media(max-height:460px)]:items-center [@media(max-height:460px)]:gap-2.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#d1fe17] text-[#1a1a1a] [@media(max-height:460px)]:size-8 [@media(max-height:460px)]:rounded-lg">
                  <Sparkles className="size-[18px] [@media(max-height:460px)]:size-4" />
                </span>
                <div className="min-w-0">
                  <h1 className="text-base font-medium text-[#1c1c19] sm:text-lg [@media(max-height:460px)]:text-sm">
                    {t.askTitle}
                  </h1>
                  <p className="text-xs leading-5 text-[#6b6c66] sm:text-sm [@media(max-height:460px)]:truncate [@media(max-height:460px)]:text-[11px] [@media(max-height:460px)]:leading-4">
                    {t.askEmpty}
                  </p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-2 sm:mt-6 sm:grid-cols-2 [@media(max-height:460px)]:mt-2.5 [@media(max-height:460px)]:grid-cols-2 [@media(max-height:460px)]:gap-1.5">
                {starters.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() =>
                      void send({
                        text: starter,
                        pipeline: DEFAULT_PIPELINE,
                        mode: "auto",
                        attachments: [],
                      })
                    }
                    className="rounded-xl bg-[#ffffff] px-3 py-2.5 text-left text-[13px] leading-5 text-[#3f403b] ring-1 ring-[#1c1c19]/[0.06] transition-colors active:bg-[#1c1c19]/[0.04] hover:ring-[#1c1c19]/20 sm:py-3 sm:text-sm [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1.5 [@media(max-height:460px)]:text-[11px] [@media(max-height:460px)]:leading-4"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((message) => (
              <div
                key={message.id}
                className={cn("flex", message.role === "user" ? "justify-end" : "justify-start")}
              >
                <div
                  className={cn(
                    "max-w-[92%] break-words rounded-2xl px-3.5 py-2.5 text-[14px] leading-6 sm:max-w-[85%] sm:px-4 sm:py-3 sm:text-sm",
                    message.role === "user"
                      ? "bg-[#d1fe17] text-[#1a1a1a]"
                      : "bg-[#f8f9f4] text-[#1c1c19] ring-1 ring-[#1c1c19]/[0.08]",
                  )}
                >
                  {message.images?.length ? (
                    <div className={cn("flex flex-wrap gap-2", message.content && "mb-2")}>
                      {message.images.map((src, idx) => (
                        <img
                          key={`${message.id}-img-${idx}`}
                          src={src}
                          alt=""
                          className="max-h-48 max-w-[200px] rounded-xl object-cover ring-1 ring-black/15"
                        />
                      ))}
                    </div>
                  ) : null}
                  {message.content ? (
                    <p className="whitespace-pre-wrap break-words">{message.content}</p>
                  ) : null}
                  {message.tools?.length ? (
                    <div className="mt-3 flex flex-col gap-2">
                      {message.tools.map((tool) => (
                        <div
                          key={`${message.id}-${tool.name}`}
                          className="rounded-xl bg-[#ffffff] px-3 py-2 ring-1 ring-[#1c1c19]/[0.06]"
                        >
                          <div className="flex flex-col items-start gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                            <p className="text-xs font-medium text-[#1c1c19]">{tool.label}</p>
                            <span className="text-[11px] text-[#6b6c66]">{tool.status}</span>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap break-words text-xs text-[#6b6c66]">
                            {tool.summary}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {message.actions?.length ? (
                    <div className="mt-3 flex flex-wrap gap-1.5 sm:gap-2">
                      {message.actions.map((action) => (
                        <Button
                          key={`${message.id}-${action.href}-${action.label}`}
                          asChild
                          variant="secondary"
                          size="sm"
                          className="min-h-8 rounded-lg"
                        >
                          <Link href={action.href}>{action.label}</Link>
                        </Button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            ))
          )}
          {loading ? (
            <p className="text-sm text-[#6b6c66]">{t.askThinking}</p>
          ) : null}
          {error ? <p className="break-words text-sm text-[#d3182a]">{error}</p> : null}
          <div ref={endRef} />
        </div>
      </div>

      <div className="shrink-0 border-t border-[#1c1c19]/[0.06] bg-[#ffffff] px-3 py-2.5 sm:px-4 sm:py-4 md:px-6 [@media(max-height:460px)]:py-1.5">
        <AskComposer
          key={handoff?.id ?? "ask"}
          value={input}
          onChange={setInput}
          onSend={(payload) => void send(payload)}
          onStop={() => abortRef.current?.abort()}
          onOpenCharacterDialog={(mode) => {
            setCharacterMode(mode);
            setCharacterOpen(true);
          }}
          loading={loading}
          suggestions={messages.length > 0 ? suggestions : []}
          initialMode={handoff?.mode}
          initialAttachments={handoff?.attachments}
          autoSend={handoff?.autoSend ?? false}
        />
      </div>

      <CharacterCreateDialog
        open={characterOpen}
        onOpenChange={setCharacterOpen}
        mode={characterMode}
        onCreate={createCharacterFromAsk}
      />
    </div>
  );
}
