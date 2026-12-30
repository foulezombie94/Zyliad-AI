export const WORKSPACE_STORE_PREFIX = "zyliad-workspace-";
export const WORKSPACE_STORE_EVENT = "zyliad-workspace-store";

export const WORKSPACE_STORE_KINDS = [
  "pages",
  "outline",
  "context",
  "briefs",
  "notebook",
] as const;

export type WorkspaceStoreKey = (typeof WORKSPACE_STORE_KINDS)[number];

let activeWorkspaceProjectId = "";

export function setActiveWorkspaceProjectId(projectId: string) {
  activeWorkspaceProjectId = projectId;
}

export function getActiveWorkspaceProjectId() {
  return activeWorkspaceProjectId;
}

export function workspaceStoreKey(projectId: string, kind: WorkspaceStoreKey) {
  return `${WORKSPACE_STORE_PREFIX}${projectId}-${kind}`;
}

function resolveProjectId(projectId?: string | null) {
  return projectId || activeWorkspaceProjectId;
}


export type WorkspacePage = {
  id: string;
  title: string;
  createdAt: string;
};

export type WorkspaceOutlineKind = "timeline" | "note" | "brief" | "export";

export type WorkspaceOutlineItem = {
  id: string;
  pageId: string;
  title: string;
  kind: WorkspaceOutlineKind;
};

export type WorkspaceContextEntry = {
  id: string;
  section?: string;
  title: string;
  body: string;
  updatedAt: string;
};

export type WorkspaceContext = {
  notes: string;
  projectId: string | null;
  updatedAt: string;
  entries: WorkspaceContextEntry[];
  prefilledAt: string | null;
};

export type WorkspaceBrief = {
  id: string;
  name: string;
  title: string;
  description: string;
  body: string;
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceNotebookKind = "image" | "video" | "audio";

export type WorkspaceNotebookDraft = {
  id: string;
  prompt: string;
  kind: WorkspaceNotebookKind;
  modelHint: string;
  createdAt: string;
};

export type WorkspaceNotebook = {
  prompt: string;
  modelHint: string;
  kind: WorkspaceNotebookKind;
  drafts: WorkspaceNotebookDraft[];
};

export type WorkspaceNotebookEntry = WorkspaceNotebookDraft;

const DEFAULT_PAGE_ID = "page-1";

function nowIso() {
  return new Date().toISOString();
}

function canUseStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function emitStoreChange(key: WorkspaceStoreKey) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(WORKSPACE_STORE_EVENT, { detail: { key } }));
}

function readJson<T>(key: string, fallback: T): T {
  if (!canUseStorage()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(projectId: string, storeKey: WorkspaceStoreKey, value: unknown) {
  if (!canUseStorage() || !projectId) return false;
  try {
    window.localStorage.setItem(workspaceStoreKey(projectId, storeKey), JSON.stringify(value));
    emitStoreChange(storeKey);
    return true;
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}

function asString(value: unknown, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

export function defaultWorkspacePages(): WorkspacePage[] {
  return [{ id: DEFAULT_PAGE_ID, title: "Page 1", createdAt: nowIso() }];
}

export function defaultWorkspaceOutline(pageId = DEFAULT_PAGE_ID): WorkspaceOutlineItem[] {
  return [{ id: "timeline", pageId, title: "Timeline", kind: "timeline" }];
}

export function defaultWorkspaceContext(): WorkspaceContext {
  return { notes: "", projectId: null, updatedAt: nowIso(), entries: [], prefilledAt: null };
}

function parsePages(value: unknown): WorkspacePage[] {
  if (!Array.isArray(value)) return defaultWorkspacePages();
  const pages = value.flatMap((item) => {
    if (!isRecord(item) || typeof item.id !== "string" || typeof item.title !== "string") return [];
    return [
      {
        id: item.id,
        title: item.title,
        createdAt: asString(item.createdAt, nowIso()),
      },
    ];
  });
  return pages.length > 0 ? pages : defaultWorkspacePages();
}

function parseOutline(value: unknown): WorkspaceOutlineItem[] {
  if (!Array.isArray(value)) return defaultWorkspaceOutline();
  const items = value.flatMap((item) => {
    if (!isRecord(item) || typeof item.id !== "string" || typeof item.title !== "string") return [];
    const kind: WorkspaceOutlineKind =
      item.kind === "note" || item.kind === "brief" || item.kind === "export" || item.kind === "timeline"
        ? item.kind
        : "note";
    return [
      {
        id: item.id,
        pageId: asString(item.pageId, DEFAULT_PAGE_ID),
        title: item.title,
        kind,
      },
    ];
  });
  return items.length > 0 ? items : defaultWorkspaceOutline();
}

function parseContextEntries(value: unknown): WorkspaceContextEntry[] {
  const list = Array.isArray(value)
    ? value
    : isRecord(value) && Array.isArray(value.entries)
      ? value.entries
      : [];
  return list.flatMap((item) => {
    if (!isRecord(item) || typeof item.id !== "string") return [];
    return [
      {
        id: item.id,
        section: typeof item.section === "string" ? item.section : undefined,
        title: asString(item.title),
        body: asString(item.body),
        updatedAt: asString(item.updatedAt, nowIso()),
      },
    ];
  });
}

function parseContext(value: unknown): WorkspaceContext {
  if (Array.isArray(value)) {
    return {
      ...defaultWorkspaceContext(),
      entries: parseContextEntries(value),
    };
  }
  if (!isRecord(value)) return defaultWorkspaceContext();
  return {
    notes: asString(value.notes),
    projectId: typeof value.projectId === "string" ? value.projectId : null,
    updatedAt: asString(value.updatedAt, nowIso()),
    entries: parseContextEntries(value),
    prefilledAt: typeof value.prefilledAt === "string" ? value.prefilledAt : null,
  };
}

function parseBriefs(value: unknown): WorkspaceBrief[] {
  const list = Array.isArray(value)
    ? value
    : isRecord(value) && Array.isArray(value.briefs)
      ? value.briefs
      : [];
  return list.flatMap((item) => {
    if (!isRecord(item) || typeof item.id !== "string") return [];
    const name = asString(item.name, asString(item.title, "Brief"));
    return [
      {
        id: item.id,
        name,
        title: asString(item.title, name),
        description: asString(item.description),
        body: asString(item.body),
        createdAt: asString(item.createdAt, nowIso()),
        updatedAt: asString(item.updatedAt, nowIso()),
      },
    ];
  });
}

function isNotebookKind(value: unknown): value is WorkspaceNotebookKind {
  return value === "image" || value === "video" || value === "audio";
}

export function defaultWorkspaceNotebook(): WorkspaceNotebook {
  return { prompt: "", modelHint: "", kind: "video", drafts: [] };
}

function parseNotebookDrafts(value: unknown): WorkspaceNotebookDraft[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!isRecord(item) || typeof item.id !== "string") return [];
    return [
      {
        id: item.id,
        prompt: asString(item.prompt, asString(item.body, asString(item.title))),
        kind: isNotebookKind(item.kind) ? item.kind : "video",
        modelHint: asString(item.modelHint),
        createdAt: asString(item.createdAt, asString(item.updatedAt, nowIso())),
      },
    ];
  });
}

function parseNotebook(value: unknown): WorkspaceNotebook {
  if (Array.isArray(value)) {
    return { ...defaultWorkspaceNotebook(), drafts: parseNotebookDrafts(value) };
  }
  if (!isRecord(value)) return defaultWorkspaceNotebook();
  return {
    prompt: asString(value.prompt),
    modelHint: asString(value.modelHint),
    kind: isNotebookKind(value.kind) ? value.kind : "video",
    drafts: parseNotebookDrafts(value.drafts),
  };
}

export function readWorkspacePages(projectId?: string | null): WorkspacePage[] {
  const id = resolveProjectId(projectId);
  if (!id) return defaultWorkspacePages();
  return parsePages(readJson<unknown>(workspaceStoreKey(id, "pages"), null));
}

export function writeWorkspacePages(pages: WorkspacePage[], projectId?: string | null) {
  const id = resolveProjectId(projectId);
  if (!id) return false;
  return writeJson(id, "pages", parsePages(pages));
}

export function readWorkspaceOutline(projectId?: string | null): WorkspaceOutlineItem[] {
  const id = resolveProjectId(projectId);
  if (!id) return defaultWorkspaceOutline();
  return parseOutline(readJson<unknown>(workspaceStoreKey(id, "outline"), null));
}

export function writeWorkspaceOutline(items: WorkspaceOutlineItem[], projectId?: string | null) {
  const id = resolveProjectId(projectId);
  if (!id) return false;
  return writeJson(id, "outline", parseOutline(items));
}

export function readWorkspaceContext(projectId?: string | null): WorkspaceContext {
  const id = resolveProjectId(projectId);
  if (!id) return defaultWorkspaceContext();
  return parseContext(readJson<unknown>(workspaceStoreKey(id, "context"), null));
}

export function writeWorkspaceContext(context: Partial<WorkspaceContext>, projectId?: string | null) {
  const id = resolveProjectId(projectId);
  if (!id) return false;
  const current = readWorkspaceContext(id);
  return writeJson(
    id,
    "context",
    parseContext({
      ...current,
      ...context,
      entries: context.entries ?? current.entries,
      projectId: context.projectId ?? current.projectId ?? id,
      updatedAt: nowIso(),
    }),
  );
}

export function readWorkspaceBriefs(projectId?: string | null): WorkspaceBrief[] {
  const id = resolveProjectId(projectId);
  if (!id) return [];
  return parseBriefs(readJson<unknown>(workspaceStoreKey(id, "briefs"), []));
}

export function writeWorkspaceBriefs(briefs: WorkspaceBrief[], projectId?: string | null) {
  const id = resolveProjectId(projectId);
  if (!id) return false;
  return writeJson(id, "briefs", { briefs: parseBriefs(briefs) });
}

export function readWorkspaceNotebook(projectId?: string | null): WorkspaceNotebook {
  const id = resolveProjectId(projectId);
  if (!id) return defaultWorkspaceNotebook();
  return parseNotebook(readJson<unknown>(workspaceStoreKey(id, "notebook"), null));
}

export function writeWorkspaceNotebook(
  notebook: WorkspaceNotebook | WorkspaceNotebookDraft[],
  projectId?: string | null,
) {
  const id = resolveProjectId(projectId);
  if (!id) return false;
  return writeJson(id, "notebook", parseNotebook(notebook));
}

export function ensureWorkspaceStore(projectId?: string | null) {
  const id = resolveProjectId(projectId);
  if (!canUseStorage() || !id) {
    return {
      pages: defaultWorkspacePages(),
      outline: defaultWorkspaceOutline(),
      context: defaultWorkspaceContext(),
      briefs: [] as WorkspaceBrief[],
      notebook: defaultWorkspaceNotebook(),
    };
  }

  if (!window.localStorage.getItem(workspaceStoreKey(id, "pages"))) {
    writeWorkspacePages(defaultWorkspacePages(), id);
  }
  if (!window.localStorage.getItem(workspaceStoreKey(id, "outline"))) {
    writeWorkspaceOutline(defaultWorkspaceOutline(), id);
  }
  if (!window.localStorage.getItem(workspaceStoreKey(id, "context"))) {
    writeJson(id, "context", { ...defaultWorkspaceContext(), projectId: id });
  }
  if (!window.localStorage.getItem(workspaceStoreKey(id, "briefs"))) {
    writeWorkspaceBriefs([], id);
  }
  if (!window.localStorage.getItem(workspaceStoreKey(id, "notebook"))) {
    writeWorkspaceNotebook(defaultWorkspaceNotebook(), id);
  }

  return {
    pages: readWorkspacePages(id),
    outline: readWorkspaceOutline(id),
    context: readWorkspaceContext(id),
    briefs: readWorkspaceBriefs(id),
    notebook: readWorkspaceNotebook(id),
  };
}

export function subscribeWorkspaceStore(listener: () => void) {
  if (typeof window === "undefined") return () => undefined;

  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key.startsWith(WORKSPACE_STORE_PREFIX)) listener();
  };
  const onLocal = () => listener();

  window.addEventListener("storage", onStorage);
  window.addEventListener(WORKSPACE_STORE_EVENT, onLocal);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(WORKSPACE_STORE_EVENT, onLocal);
  };
}
