"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, Paperclip, Plus, X } from "lucide-react";
import { fileToBase64 } from "@/lib/file";
import { writeHomeDraft } from "@/lib/homeDraft";

type GenerateMoreBarProps = {
  locale: string;
  projectId?: string | null;
};

type PendingAttachment = {
  id: string;
  name: string;
  type: string;
  size: number;
  base64: string;
};

const COPY = {
  fr: {
    plus: "Nouveau prompt",
    attach: "Joindre un fichier",
    prompt: "Générer plus",
    send: "Générer",
    remove: "Retirer le fichier",
    attached: "Fichier joint",
  },
  en: {
    plus: "New prompt",
    attach: "Attach a file",
    prompt: "Generate more",
    send: "Generate",
    remove: "Remove file",
    attached: "Attached file",
  },
} as const;

export function GenerateMoreBar({ locale, projectId }: GenerateMoreBarProps) {
  const router = useRouter();
  const copy = COPY[locale === "en" ? "en" : "fr"];
  const inputId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [prompt, setPrompt] = useState("");
  const [attachment, setAttachment] = useState<PendingAttachment | null>(null);
  const [sending, setSending] = useState(false);

  async function onFile(file: File | undefined) {
    if (!file) return;
    try {
      const encoded = await fileToBase64(file);
      setAttachment({
        id: crypto.randomUUID(),
        name: file.name,
        type: encoded.mime,
        size: file.size,
        base64: encoded.base64,
      });
    } catch {
      setAttachment(null);
    }
  }

  function goCreate(text: string) {
    const params = new URLSearchParams();
    if (text) params.set("prompt", text);
    if (projectId) params.set("project", projectId);
    const query = params.toString();
    router.push(query ? `/studio/create?${query}` : "/studio/create");
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = prompt.trim();
    if (sending || (!text && !attachment)) return;
    setSending(true);

    if (attachment) {
      writeHomeDraft({
        text,
        mode: "production",
        projectId: projectId ?? null,
        attachment: {
          id: attachment.id,
          name: attachment.name,
          type: attachment.type,
          size: attachment.size,
          base64: attachment.base64,
        },
      });
    }

    goCreate(text);
  }

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-6 z-20 flex justify-center px-4">
      <form
        onSubmit={onSubmit}
        className="pointer-events-auto flex h-[52px] w-[min(560px,100%)] items-center gap-1 rounded-full border border-white/10 bg-[#1c1c1c] px-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.45)]"
      >
        <button
          type="button"
          onClick={() => router.push("/studio/create")}
          aria-label={copy.plus}
          className="grid size-10 shrink-0 place-items-center rounded-full text-white/80 transition-colors duration-150 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
        >
          <Plus size={18} strokeWidth={1.8} />
        </button>

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          aria-label={copy.attach}
          className="grid size-10 shrink-0 place-items-center rounded-full text-white/80 transition-colors duration-150 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
        >
          <Paperclip size={17} strokeWidth={1.8} />
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*,video/*"
          className="sr-only"
          onChange={(event) => {
            void onFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />

        <label htmlFor={inputId} className="sr-only">
          {copy.prompt}
        </label>
        <input
          id={inputId}
          name="prompt"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          placeholder={copy.prompt}
          autoComplete="off"
          enterKeyHint="send"
          className="min-w-0 flex-1 bg-transparent px-1 text-[15px] leading-5 text-white outline-none placeholder:text-white/40"
        />

        {attachment ? (
          <button
            type="button"
            onClick={() => setAttachment(null)}
            aria-label={`${copy.remove}: ${attachment.name}`}
            title={attachment.name}
            className="mr-0.5 inline-flex h-8 max-w-[92px] items-center gap-1 rounded-full bg-white/10 px-2 text-[13px] text-white/80"
          >
            <span className="truncate">{copy.attached}</span>
            <X size={12} />
          </button>
        ) : null}

        <button
          type="submit"
          aria-label={copy.send}
          className="grid size-10 shrink-0 place-items-center rounded-full transition-opacity duration-150 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-40"
          style={{ backgroundColor: "#ffffff", color: "#141414" }}
          disabled={sending || (!prompt.trim() && !attachment)}
        >
          <ArrowUp size={18} strokeWidth={2.2} />
        </button>
      </form>
    </div>
  );
}
