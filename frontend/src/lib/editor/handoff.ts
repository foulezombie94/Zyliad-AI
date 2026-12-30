/** Hand-off written by the chat (Ask Zyliad) after the first message, read once by the editor. */

export const EDITOR_HANDOFF_KEY = "zyliad-editor-handoff";
const LAST_PROJECT_KEY = "zyliad-editor-last-project";

export type EditorHandoffTool = {
  label: string;
  status: string;
  summary: string;
};

export type EditorHandoffImage = {
  name: string;
  mime: string;
  base64: string;
};

export type EditorHandoff = {
  id: string;
  prompt: string;
  reply: string;
  tools: EditorHandoffTool[];
  image?: EditorHandoffImage | null;
  createdAt: number;
};

export function writeEditorHandoff(input: {
  prompt: string;
  reply: string;
  tools?: EditorHandoffTool[];
  image?: EditorHandoffImage | null;
}): boolean {
  if (typeof window === "undefined") return false;
  try {
    const payload: EditorHandoff = {
      id: crypto.randomUUID(),
      prompt: input.prompt.slice(0, 2000),
      reply: input.reply.slice(0, 6000),
      tools: (input.tools ?? []).slice(0, 6).map((tool) => ({
        label: tool.label.slice(0, 80),
        status: tool.status.slice(0, 24),
        summary: tool.summary.slice(0, 400),
      })),
      image:
        input.image?.base64 && input.image.name
          ? {
              name: input.image.name.slice(0, 120),
              mime: input.image.mime.slice(0, 80) || "image/jpeg",
              base64: input.image.base64,
            }
          : null,
      createdAt: Date.now(),
    };
    window.sessionStorage.setItem(EDITOR_HANDOFF_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function takeEditorHandoff(): EditorHandoff | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(EDITOR_HANDOFF_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(EDITOR_HANDOFF_KEY);
    const parsed = JSON.parse(raw) as Partial<EditorHandoff> | null;
    if (!parsed || typeof parsed.prompt !== "string") return null;
    return {
      id: typeof parsed.id === "string" ? parsed.id : crypto.randomUUID(),
      prompt: parsed.prompt,
      reply: typeof parsed.reply === "string" ? parsed.reply : "",
      tools: Array.isArray(parsed.tools) ? parsed.tools : [],
      image:
        parsed.image &&
        typeof parsed.image === "object" &&
        typeof parsed.image.name === "string" &&
        typeof parsed.image.base64 === "string"
          ? {
              name: parsed.image.name,
              mime: typeof parsed.image.mime === "string" ? parsed.image.mime : "image/jpeg",
              base64: parsed.image.base64,
            }
          : null,
      createdAt: typeof parsed.createdAt === "number" ? parsed.createdAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function rememberLastProject(projectId: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (projectId) window.localStorage.setItem(LAST_PROJECT_KEY, projectId);
    else window.localStorage.removeItem(LAST_PROJECT_KEY);
  } catch {
    undefined;
  }
}

export function readLastProject(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(LAST_PROJECT_KEY);
  } catch {
    return null;
  }
}
