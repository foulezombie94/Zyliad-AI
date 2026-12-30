import { DEFAULT_STYLE, defaultContext } from "@/lib/editor/defaults";
import { clampClipStart } from "@/lib/editor/timeline";
import type { EditorDoc, ProjectContext, SubtitleStyle, TimelineClip } from "@/lib/editor/types";

const EDITOR_DRAFT_PREFIX = "zyliad-editor:";
const ALLOWED_FONTS = new Set(["Arial", "Georgia", "Verdana", "Impact"]);
const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

export function cloneDoc(doc: EditorDoc): EditorDoc {
  return JSON.parse(JSON.stringify(doc)) as EditorDoc;
}

export function isTicketUrl(url: string) {
  return /[?&]ticket=/.test(url);
}

function persistableUrl() {
  return "";
}

function finiteNumber(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function safeColor(value: unknown, fallback: string) {
  return typeof value === "string" && HEX_COLOR.test(value) ? value : fallback;
}

function safeText(value: unknown, fallback: string, max: number) {
  return typeof value === "string" ? value.slice(0, max) : fallback;
}

export function sanitizeContext(context: ProjectContext | undefined): ProjectContext {
  const fallback = defaultContext(false);
  return {
    tone: safeText(context?.tone, fallback.tone, 160),
    brandRules: safeText(context?.brandRules, fallback.brandRules, 1200),
    constraints: safeText(context?.constraints, fallback.constraints, 800),
  };
}

export function sanitizeSubtitleStyle(style: SubtitleStyle | undefined): SubtitleStyle {
  const position = style?.position;
  return {
    font: style?.font && ALLOWED_FONTS.has(style.font) ? style.font : DEFAULT_STYLE.font,
    size: Math.min(64, Math.max(16, finiteNumber(style?.size, DEFAULT_STYLE.size))),
    color: safeColor(style?.color, DEFAULT_STYLE.color),
    outline: safeColor(style?.outline, DEFAULT_STYLE.outline),
    background: style?.background ? safeColor(style.background, "") : "",
    position: position === "top" || position === "center" || position === "bottom" ? position : DEFAULT_STYLE.position,
  };
}

function sanitizeClip(clip: TimelineClip): TimelineClip {
  return {
    ...clip,
    start: clampClipStart(finiteNumber(clip.start, 0)),
    inPoint: finiteNumber(clip.inPoint, 0),
    outPoint: finiteNumber(clip.outPoint, 3),
    speed: finiteNumber(clip.speed, 1),
    volume: finiteNumber(clip.volume, 1),
    opacity: finiteNumber(clip.opacity, 1),
    fadeIn: finiteNumber(clip.fadeIn, 0),
    fadeOut: finiteNumber(clip.fadeOut, 0),
    scale: finiteNumber(clip.scale, 1),
    brightness: finiteNumber(clip.brightness, 0),
    contrast: finiteNumber(clip.contrast, 1),
    saturation: finiteNumber(clip.saturation, 1),
    blur: finiteNumber(clip.blur, 0),
    transitionDuration: finiteNumber(clip.transitionDuration, 0.4),
    style: sanitizeSubtitleStyle(clip.style),
  };
}

export function sanitizeLoadedDoc(doc: EditorDoc): EditorDoc {
  return {
    ...doc,
    context: sanitizeContext(doc.context),
    assets: (doc.assets ?? []).map((asset) => ({
      ...asset,
      url: persistableUrl(),
    })),
    tracks: (doc.tracks ?? []).map((track) => ({
      ...track,
      clips: (track.clips ?? []).map(sanitizeClip),
    })),
  };
}

export function persistableDoc(doc: EditorDoc): EditorDoc {
  const sanitized = sanitizeLoadedDoc(doc);
  return {
    ...sanitized,
    assets: sanitized.assets.map((asset) => ({
      ...asset,
      url: persistableUrl(),
    })),
  };
}

export function storageKey(userId: string, projectId: string | null) {
  return `${EDITOR_DRAFT_PREFIX}${userId}:${projectId ?? "blank"}`;
}

export function clearAllEditorDrafts() {
  const keys: string[] = [];
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (key?.startsWith(EDITOR_DRAFT_PREFIX)) keys.push(key);
  }
  for (const key of keys) window.localStorage.removeItem(key);
}
