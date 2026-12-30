export type HomeDraftMode = "auto" | "story" | "production" | "edit" | "content";

export type HomeDraftAttachment = {
  id: string;
  name: string;
  type: string;
  size: number;
  base64?: string;
};

export type HomeDraft = {
  text: string;
  mode: HomeDraftMode;
  model?: string;
  projectId?: string | null;
  attachment?: HomeDraftAttachment | null;
};

export const HOME_DRAFT_KEY = "zyliad-home-draft";
export const HOME_DRAFT_MODES: HomeDraftMode[] = ["auto", "story", "production", "edit", "content"];

/** Hand a prompt composed on the studio home over to the agent or the editor. */
export function writeHomeDraft(draft: HomeDraft): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.sessionStorage.setItem(HOME_DRAFT_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

/** Read and clear the pending home draft. Returns null when nothing valid is stored. */
export function takeHomeDraft(): HomeDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(HOME_DRAFT_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(HOME_DRAFT_KEY);
    const parsed = JSON.parse(raw) as Partial<HomeDraft> | null;
    if (!parsed || typeof parsed.text !== "string") return null;
    const mode = HOME_DRAFT_MODES.includes(parsed.mode as HomeDraftMode)
      ? (parsed.mode as HomeDraftMode)
      : "auto";
    let attachment: HomeDraftAttachment | null = null;
    const rawAttachment = parsed.attachment;
    if (
      rawAttachment &&
      typeof rawAttachment === "object" &&
      typeof rawAttachment.name === "string" &&
      typeof rawAttachment.base64 === "string" &&
      rawAttachment.base64.length > 0
    ) {
      attachment = {
        id: typeof rawAttachment.id === "string" ? rawAttachment.id : "home-reference",
        name: rawAttachment.name,
        type: typeof rawAttachment.type === "string" ? rawAttachment.type : "image/jpeg",
        size: typeof rawAttachment.size === "number" ? rawAttachment.size : 0,
        base64: rawAttachment.base64,
      };
    }
    return {
      text: parsed.text,
      mode,
      model: typeof parsed.model === "string" ? parsed.model : undefined,
      projectId: typeof parsed.projectId === "string" ? parsed.projectId : null,
      attachment,
    };
  } catch {
    return null;
  }
}
