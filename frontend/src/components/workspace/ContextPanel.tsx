"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { CharacterPortrait } from "@/components/CharacterPortrait";
import { useWorkspaceProjectId } from "@/components/workspace/WorkspaceProjectContext";
import {
  ensureWorkspaceStore,
  readWorkspaceContext,
  subscribeWorkspaceStore,
  writeWorkspaceContext,
  type WorkspaceContext,
  type WorkspaceContextEntry,
} from "@/components/workspace/workspaceStore";
import { api } from "@/lib/api";
import type { Character, Project } from "@/lib/types";

export const CONTEXT_SECTIONS = ["cast"] as const;
export type ContextSectionId = (typeof CONTEXT_SECTIONS)[number];

const COPY = {
  fr: {
    kicker: "Mémoire du projet",
    title: "Contexte",
    lead: "Les personnages du projet, avec leur image et leur fiche.",
    add: "Ajouter un personnage",
    emptyTitle: "Aucun personnage",
    emptyHint: "Ajoutez un personnage pour ce projet.",
    titlePlaceholder: "Nom",
    bodyPlaceholder: "Rôle, apparence, voix…",
    remove: "Supprimer",
    saved: "Enregistré",
    prefill: "Prérempli depuis vos personnages.",
    loading: "Chargement du contexte…",
    sections: {
      cast: { title: "Personnage", hint: "Image, identité, apparence et voix." },
    },
  },
  en: {
    kicker: "Project memory",
    title: "Context",
    lead: "The project characters, with their image and sheet.",
    add: "Add character",
    emptyTitle: "No characters yet",
    emptyHint: "Add a character for this project.",
    titlePlaceholder: "Name",
    bodyPlaceholder: "Role, look, voice…",
    remove: "Delete",
    saved: "Saved",
    prefill: "Prefilled from your characters.",
    loading: "Loading context…",
    sections: {
      cast: { title: "Character", hint: "Image, identity, appearance, and voice." },
    },
  },
} as const;

function nowIso() {
  return new Date().toISOString();
}

function newId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `ctx-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function isSection(value: unknown): value is ContextSectionId {
  return typeof value === "string" && (CONTEXT_SECTIONS as readonly string[]).includes(value);
}

function sectionOf(entry: WorkspaceContextEntry): ContextSectionId {
  return isSection(entry.section) ? entry.section : "cast";
}

function characterBody(character: Character) {
  const lines = [
    `# ${character.name}`,
    character.identity?.role ? `**Role:** ${character.identity.role}` : null,
    character.identity?.personality ? `**Personality:** ${character.identity.personality}` : null,
    character.appearance?.description ? `**Look:** ${character.appearance.description}` : null,
    character.appearance?.wardrobe ? `**Wardrobe:** ${character.appearance.wardrobe}` : null,
    character.voice?.description ? `**Voice:** ${character.voice.description}` : null,
  ].filter(Boolean);
  return lines.join("\n\n");
}

function latestProject(projects: Project[]) {
  return [...projects].sort((a, b) => {
    const left = Date.parse(b.updated_at || b.created_at) || 0;
    const right = Date.parse(a.updated_at || a.created_at) || 0;
    return left - right;
  })[0];
}

async function buildPrefillEntries(requestedProjectId: string | null): Promise<{ entries: WorkspaceContextEntry[]; projectId: string | null }> {
  const entries: WorkspaceContextEntry[] = [];
  const stamp = nowIso();
  let projectId: string | null = requestedProjectId;

  const [charactersResult, projectsResult] = await Promise.allSettled([
    api<Character[]>("/v1/characters"),
    api<Project[]>("/v1/projects"),
  ]);

  if (projectsResult.status === "fulfilled") {
    const project =
      (requestedProjectId
        ? projectsResult.value.find((item) => item.id === requestedProjectId)
        : undefined) ?? latestProject(projectsResult.value);
    if (project) projectId = project.id;
  }

  if (charactersResult.status === "fulfilled") {
    for (const character of charactersResult.value) {
      if (!character?.name) continue;
      entries.push({
        id: newId(),
        section: "cast",
        title: character.name,
        body: characterBody(character),
        updatedAt: stamp,
      });
    }
  }

  return { entries, projectId };
}

export function ContextPanel() {
  const { locale } = useLanguage();
  const copy = COPY[locale === "en" ? "en" : "fr"];
  const projectId = useWorkspaceProjectId();
  const [store, setStore] = useState<WorkspaceContext | null>(null);
  const [characters, setCharacters] = useState<Character[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);

  const persist = useCallback((next: WorkspaceContext) => {
    setStore(next);
    writeWorkspaceContext(next, projectId);
    setSavedFlash(true);
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    ensureWorkspaceStore(projectId);
    const existing = readWorkspaceContext(projectId);
    const characterEntries = existing.entries.filter((entry) => sectionOf(entry) === "cast");
    const scoped = { ...existing, entries: characterEntries };
    if (characterEntries.length !== existing.entries.length) {
      writeWorkspaceContext(scoped, projectId);
    }
    setStore(scoped);
    setActiveId(characterEntries[0]?.id ?? null);

    api<Character[]>("/v1/characters")
      .then((list) => {
        if (!cancelled) setCharacters(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (!cancelled) setCharacters([]);
      });

    async function hydrate() {
      if (characterEntries.length > 0 || existing.prefilledAt) return;
      const prefilled = await buildPrefillEntries(projectId);
      if (cancelled) return;
      if (prefilled.entries.length === 0) return;
      const next: WorkspaceContext = {
        ...scoped,
        entries: prefilled.entries,
        projectId: prefilled.projectId,
        prefilledAt: nowIso(),
        updatedAt: nowIso(),
      };
      writeWorkspaceContext(next, projectId);
      setStore(next);
      setActiveId(prefilled.entries[0]?.id ?? null);
    }

    void hydrate();
    const unsubscribe = subscribeWorkspaceStore(() => {
      const latest = readWorkspaceContext(projectId);
      const entries = latest.entries.filter((entry) => sectionOf(entry) === "cast");
      setStore({ ...latest, entries });
      setActiveId((current) =>
        current && entries.some((entry) => entry.id === current)
          ? current
          : (entries[0]?.id ?? null),
      );
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [projectId]);

  useEffect(() => {
    if (!savedFlash) return;
    const timer = window.setTimeout(() => setSavedFlash(false), 1200);
    return () => window.clearTimeout(timer);
  }, [savedFlash]);

  const grouped = useMemo(() => {
    const map = Object.fromEntries(CONTEXT_SECTIONS.map((section) => [section, [] as WorkspaceContextEntry[]])) as Record<
      ContextSectionId,
      WorkspaceContextEntry[]
    >;
    for (const entry of store?.entries ?? []) map[sectionOf(entry)].push(entry);
    return map;
  }, [store?.entries]);

  const active = store?.entries.find((entry) => entry.id === activeId) ?? null;
  const activeCharacter = characters.find(
    (character) => character.name.trim().toLowerCase() === (active?.title ?? "").trim().toLowerCase(),
  );

  function addEntry(section: ContextSectionId) {
    if (!store) return;
    const entry: WorkspaceContextEntry = {
      id: newId(),
      section,
      title: "",
      body: "",
      updatedAt: nowIso(),
    };
    persist({ ...store, entries: [entry, ...store.entries], updatedAt: nowIso() });
    setActiveId(entry.id);
  }

  function updateEntry(id: string, patch: Partial<Pick<WorkspaceContextEntry, "title" | "body">>) {
    if (!store) return;
    persist({
      ...store,
      entries: store.entries.map((entry) =>
        entry.id === id ? { ...entry, ...patch, updatedAt: nowIso() } : entry,
      ),
      updatedAt: nowIso(),
    });
  }

  function removeEntry(id: string) {
    if (!store) return;
    const entries = store.entries.filter((entry) => entry.id !== id);
    persist({ ...store, entries, updatedAt: nowIso() });
    if (activeId === id) setActiveId(entries[0]?.id ?? null);
  }

  if (!store) {
    return (
      <div className="min-h-full bg-[#141414] px-5 py-6 text-[13px] text-[#8a8a8a]">{copy.loading}</div>
    );
  }

  return (
    <div className="min-h-full bg-[#141414] text-white">
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6 px-5 py-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[12px] tracking-[0.08em] text-[#8a8a8a] uppercase">{copy.kicker}</p>
            <h1 className="mt-1 text-[20px] leading-6 font-semibold tracking-[-0.02em]">{copy.title}</h1>
            <p className="mt-2 max-w-[640px] text-[13px] leading-5 text-[#9a9a9a]">{copy.lead}</p>
          </div>
          {savedFlash ? <p className="text-[12px] text-[#8a8a8a]">{copy.saved}</p> : null}
        </header>

        {store.prefilledAt ? (
          <p className="rounded-lg border border-white/[0.06] bg-white/[0.03] px-3 py-2 text-[13px] text-[#b0b0b0]">
            {copy.prefill}
          </p>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
          <div className="flex flex-col gap-3">
            {CONTEXT_SECTIONS.map((section) => {
              const items = grouped[section];
              const meta = copy.sections[section];
              return (
                <section
                  key={section}
                  className="rounded-xl border border-white/[0.06] bg-[#1a1a1a] p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-[13px] font-medium text-white">{meta.title}</h2>
                      <p className="mt-0.5 text-[12px] leading-4 text-[#7a7a7a]">{meta.hint}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => addEntry(section)}
                      aria-label={copy.add}
                      className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-white/[0.06] px-2 text-[12px] text-white hover:bg-white/[0.1]"
                    >
                      <Plus size={12} />
                      {copy.add}
                    </button>
                  </div>
                  {items.length === 0 ? (
                    <div className="mt-3 rounded-lg border border-dashed border-white/[0.08] px-3 py-4">
                      <p className="text-[13px] text-[#cfcfcf]">{copy.emptyTitle}</p>
                      <p className="mt-1 text-[12px] text-[#7a7a7a]">{copy.emptyHint}</p>
                      <button
                        type="button"
                        onClick={() => addEntry(section)}
                        className="mt-3 text-[12px] font-medium text-[#d1fe17] hover:underline"
                      >
                        {copy.add}
                      </button>
                    </div>
                  ) : (
                    <ul className="mt-3 flex flex-col gap-1">
                      {items.map((entry) => (
                        <li key={entry.id}>
                          <button
                            type="button"
                            onClick={() => setActiveId(entry.id)}
                            className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] ${
                              activeId === entry.id
                                ? "bg-white/[0.1] text-white"
                                : "text-[#c8c8c8] hover:bg-white/[0.05]"
                            }`}
                          >
                            <span className="size-8 shrink-0 overflow-hidden rounded-md bg-[#101114]">
                              <CharacterPortrait
                                assetId={
                                  characters.find(
                                    (character) =>
                                      character.name.trim().toLowerCase() === entry.title.trim().toLowerCase(),
                                  )?.reference_asset_id
                                }
                                name={entry.title.trim() || copy.titlePlaceholder}
                              />
                            </span>
                            <span className="truncate">{entry.title.trim() || copy.titlePlaceholder}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>

          <section className="min-h-[420px] rounded-xl border border-white/[0.06] bg-[#1a1a1a] p-4">
            {active ? (
              <div className="flex h-full flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[12px] text-[#8a8a8a]">{copy.sections[sectionOf(active)].title}</p>
                  <button
                    type="button"
                    onClick={() => removeEntry(active.id)}
                    className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-[#b0b0b0] hover:bg-white/[0.06] hover:text-white"
                  >
                    <Trash2 size={12} />
                    {copy.remove}
                  </button>
                </div>
                <div className="h-40 w-32 overflow-hidden rounded-xl bg-[#101114]">
                  <CharacterPortrait
                    assetId={activeCharacter?.reference_asset_id}
                    name={active.title.trim() || copy.titlePlaceholder}
                  />
                </div>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] text-[#9a9a9a]">{copy.titlePlaceholder}</span>
                  <input
                    value={active.title}
                    onChange={(event) => updateEntry(active.id, { title: event.target.value })}
                    placeholder={copy.titlePlaceholder}
                    className="h-9 rounded-lg border border-white/[0.08] bg-[#141414] px-3 text-[14px] text-white outline-none placeholder:text-[#5c5c5c] focus:border-white/20"
                  />
                </label>
                <label className="flex min-h-0 flex-1 flex-col gap-1.5">
                  <span className="text-[13px] text-[#9a9a9a]">Markdown</span>
                  <textarea
                    value={active.body}
                    onChange={(event) => updateEntry(active.id, { body: event.target.value })}
                    placeholder={copy.bodyPlaceholder}
                    className="min-h-[280px] flex-1 resize-y rounded-lg border border-white/[0.08] bg-[#141414] px-3 py-2 font-mono text-[13px] leading-5 text-[#ececec] outline-none placeholder:text-[#5c5c5c] focus:border-white/20"
                  />
                </label>
              </div>
            ) : (
              <div className="flex h-full min-h-[360px] flex-col items-start justify-center">
                <p className="text-[14px] text-white">{copy.emptyTitle}</p>
                <p className="mt-1 text-[13px] text-[#8a8a8a]">{copy.emptyHint}</p>
                <button
                  type="button"
                  onClick={() => addEntry("cast")}
                  className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#d1fe17] px-3 text-[13px] font-medium text-[#1a1a1a]"
                >
                  <Plus size={14} />
                  {copy.add}
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
