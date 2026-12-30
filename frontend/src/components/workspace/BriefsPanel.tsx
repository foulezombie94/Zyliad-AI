"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { useWorkspaceProjectId } from "@/components/workspace/WorkspaceProjectContext";
import {
  ensureWorkspaceStore,
  readWorkspaceBriefs,
  subscribeWorkspaceStore,
  writeWorkspaceBriefs,
  type WorkspaceBrief,
} from "@/components/workspace/workspaceStore";

const COPY = {
  fr: {
    kicker: "Documents partagés",
    title: "Briefs",
    lead: "Notes markdown pour une scène, un épisode ou un livrable. Toute l’équipe d’agents s’y réfère.",
    create: "Nouveau brief",
    name: "Nom",
    description: "Description",
    namePlaceholder: "Ouverture, épisode 1, cut social…",
    descriptionPlaceholder: "À quoi sert ce brief",
    body: "Markdown",
    bodyPlaceholder: "# Brief\n\nPersonnages, lieux, règles visuelles…",
    emptyTitle: "Aucun brief pour le moment",
    emptyHint: "Créez un brief avec un nom et une description.",
    save: "Créer le brief",
    cancel: "Annuler",
    remove: "Supprimer",
    required: "Indiquez un nom pour le brief.",
    saved: "Enregistré",
    loading: "Chargement des briefs…",
  },
  en: {
    kicker: "Shared documents",
    title: "Briefs",
    lead: "Markdown notes for a scene, episode, or deliverable. The crew works from the same brief.",
    create: "New brief",
    name: "Name",
    description: "Description",
    namePlaceholder: "Opening, episode 1, social cut…",
    descriptionPlaceholder: "What this brief is for",
    body: "Markdown",
    bodyPlaceholder: "# Brief\n\nCharacters, locations, visual rules…",
    emptyTitle: "No briefs yet",
    emptyHint: "Create a brief with a name and a description.",
    save: "Create brief",
    cancel: "Cancel",
    remove: "Delete",
    required: "Give the brief a name.",
    saved: "Saved",
    loading: "Loading briefs…",
  },
} as const;

function nowIso() {
  return new Date().toISOString();
}

function newId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `brief-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function starterBody(name: string, description: string) {
  const heading = name.trim() || "Brief";
  const lead = description.trim();
  return lead ? `# ${heading}\n\n${lead}\n` : `# ${heading}\n`;
}

function briefLabel(brief: WorkspaceBrief) {
  return brief.name.trim() || brief.title.trim() || "Brief";
}

export function BriefsPanel() {
  const { locale } = useLanguage();
  const copy = COPY[locale === "en" ? "en" : "fr"];
  const projectId = useWorkspaceProjectId();
  const [briefs, setBriefs] = useState<WorkspaceBrief[] | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [touched, setTouched] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);

  useEffect(() => {
    ensureWorkspaceStore(projectId);
    const existing = readWorkspaceBriefs(projectId);
    setBriefs(existing);
    setActiveId(existing[0]?.id ?? null);
    return subscribeWorkspaceStore(() => {
      const latest = readWorkspaceBriefs(projectId);
      setBriefs(latest);
      setActiveId((current) =>
        current && latest.some((brief) => brief.id === current) ? current         : (latest[0]?.id ?? null),
      );
    });
  }, [projectId]);

  useEffect(() => {
    if (!savedFlash) return;
    const timer = window.setTimeout(() => setSavedFlash(false), 1200);
    return () => window.clearTimeout(timer);
  }, [savedFlash]);

  const active = useMemo(
    () => briefs?.find((brief) => brief.id === activeId) ?? null,
    [activeId, briefs],
  );

  function persist(next: WorkspaceBrief[]) {
    setBriefs(next);
    writeWorkspaceBriefs(next, projectId);
    setSavedFlash(true);
  }

  function openCreate() {
    setCreating(true);
    setName("");
    setDescription("");
    setTouched(false);
  }

  function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTouched(true);
    const trimmed = name.trim();
    if (!trimmed || !briefs) return;
    const stamp = nowIso();
    const brief: WorkspaceBrief = {
      id: newId(),
      name: trimmed,
      title: trimmed,
      description: description.trim(),
      body: starterBody(trimmed, description),
      createdAt: stamp,
      updatedAt: stamp,
    };
    persist([brief, ...briefs]);
    setActiveId(brief.id);
    setCreating(false);
    setName("");
    setDescription("");
    setTouched(false);
  }

  function updateBrief(
    id: string,
    patch: Partial<Pick<WorkspaceBrief, "name" | "title" | "description" | "body">>,
  ) {
    if (!briefs) return;
    persist(
      briefs.map((brief) => (brief.id === id ? { ...brief, ...patch, updatedAt: nowIso() } : brief)),
    );
  }

  function removeBrief(id: string) {
    if (!briefs) return;
    const next = briefs.filter((brief) => brief.id !== id);
    persist(next);
    if (activeId === id) setActiveId(next[0]?.id ?? null);
  }

  if (!briefs) {
    return (
      <div className="min-h-full bg-[#141414] px-5 py-6 text-[13px] text-[#8a8a8a]">{copy.loading}</div>
    );
  }

  const nameInvalid = touched && !name.trim();

  return (
    <div className="min-h-full bg-[#141414] text-white">
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6 px-5 py-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[12px] tracking-[0.08em] text-[#8a8a8a] uppercase">{copy.kicker}</p>
            <h1 className="mt-1 text-[20px] leading-6 font-semibold tracking-[-0.02em]">{copy.title}</h1>
            <p className="mt-2 max-w-[640px] text-[13px] leading-5 text-[#9a9a9a]">{copy.lead}</p>
          </div>
          <div className="flex items-center gap-3">
            {savedFlash ? <p className="text-[12px] text-[#8a8a8a]">{copy.saved}</p> : null}
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#d1fe17] px-3 text-[13px] font-medium text-[#1a1a1a]"
            >
              <Plus size={14} />
              {copy.create}
            </button>
          </div>
        </header>

        {creating ? (
          <form
            onSubmit={onCreate}
            className="rounded-xl border border-white/[0.06] bg-[#1a1a1a] p-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] text-[#9a9a9a]">{copy.name}</span>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  onBlur={() => setTouched(true)}
                  placeholder={copy.namePlaceholder}
                  aria-invalid={nameInvalid}
                  className="h-9 rounded-lg border border-white/[0.08] bg-[#141414] px-3 text-[14px] text-white outline-none placeholder:text-[#5c5c5c] focus:border-white/20"
                />
                {nameInvalid ? (
                  <span role="alert" className="text-[12px] text-[#ff8a8a]">
                    {copy.required}
                  </span>
                ) : null}
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] text-[#9a9a9a]">{copy.description}</span>
                <input
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder={copy.descriptionPlaceholder}
                  className="h-9 rounded-lg border border-white/[0.08] bg-[#141414] px-3 text-[14px] text-white outline-none placeholder:text-[#5c5c5c] focus:border-white/20"
                />
              </label>
            </div>
            <div className="mt-4 flex gap-2">
              <button
                type="submit"
                className="inline-flex h-8 items-center rounded-lg bg-[#d1fe17] px-3 text-[13px] font-medium text-[#1a1a1a]"
              >
                {copy.save}
              </button>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="inline-flex h-8 items-center rounded-lg px-3 text-[13px] text-[#c8c8c8] hover:bg-white/[0.06]"
              >
                {copy.cancel}
              </button>
            </div>
          </form>
        ) : null}

        {briefs.length === 0 && !creating ? (
          <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#1a1a1a] px-5 py-10">
            <h2 className="text-[15px] font-medium">{copy.emptyTitle}</h2>
            <p className="mt-1 text-[13px] text-[#8a8a8a]">{copy.emptyHint}</p>
            <button
              type="button"
              onClick={openCreate}
              className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#d1fe17] px-3 text-[13px] font-medium text-[#1a1a1a]"
            >
              <Plus size={14} />
              {copy.create}
            </button>
          </div>
        ) : null}

        {briefs.length > 0 ? (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
            <ul className="flex flex-col gap-1 rounded-xl border border-white/[0.06] bg-[#1a1a1a] p-2">
              {briefs.map((brief) => (
                <li key={brief.id}>
                  <button
                    type="button"
                    onClick={() => setActiveId(brief.id)}
                    className={`w-full rounded-lg px-3 py-2 text-left ${
                      activeId === brief.id ? "bg-white/[0.1]" : "hover:bg-white/[0.05]"
                    }`}
                  >
                    <p className="truncate text-[13px] font-medium text-white">{briefLabel(brief)}</p>
                    <p className="mt-0.5 truncate text-[12px] text-[#8a8a8a]">
                      {brief.description || copy.descriptionPlaceholder}
                    </p>
                  </button>
                </li>
              ))}
            </ul>

            {active ? (
              <section className="rounded-xl border border-white/[0.06] bg-[#1a1a1a] p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[12px] text-[#8a8a8a]">{copy.body}</p>
                  <button
                    type="button"
                    onClick={() => removeBrief(active.id)}
                    className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-[#b0b0b0] hover:bg-white/[0.06] hover:text-white"
                  >
                    <Trash2 size={12} />
                    {copy.remove}
                  </button>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[13px] text-[#9a9a9a]">{copy.name}</span>
                    <input
                      value={active.name || active.title}
                      onChange={(event) =>
                        updateBrief(active.id, { name: event.target.value, title: event.target.value })
                      }
                      className="h-9 rounded-lg border border-white/[0.08] bg-[#141414] px-3 text-[14px] text-white outline-none focus:border-white/20"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[13px] text-[#9a9a9a]">{copy.description}</span>
                    <input
                      value={active.description}
                      onChange={(event) => updateBrief(active.id, { description: event.target.value })}
                      className="h-9 rounded-lg border border-white/[0.08] bg-[#141414] px-3 text-[14px] text-white outline-none focus:border-white/20"
                    />
                  </label>
                </div>
                <label className="mt-3 flex flex-col gap-1.5">
                  <span className="text-[13px] text-[#9a9a9a]">{copy.body}</span>
                  <textarea
                    value={active.body}
                    onChange={(event) => updateBrief(active.id, { body: event.target.value })}
                    placeholder={copy.bodyPlaceholder}
                    className="min-h-[320px] resize-y rounded-lg border border-white/[0.08] bg-[#141414] px-3 py-2 font-mono text-[13px] leading-5 text-[#ececec] outline-none placeholder:text-[#5c5c5c] focus:border-white/20"
                  />
                </label>
              </section>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
