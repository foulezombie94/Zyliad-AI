import type { EditorDoc, SubtitleStyle, TimelineClip, Track } from "@/lib/editor/types";

export const DEFAULT_STYLE: SubtitleStyle = {
  font: "Arial",
  size: 28,
  color: "#FFFFFF",
  outline: "#000000",
  background: "",
  position: "bottom",
};

export const AUDIO_ACCEPT = ".mp3,.wav,.m4a,.aac,.ogg,audio/mpeg,audio/wav,audio/mp4,audio/aac,audio/ogg";
export const MEDIA_ACCEPT = "video/mp4,video/webm,video/quicktime,image/jpeg,image/png,image/webp,.mp4,.webm,.mov,.jpg,.jpeg,.png,.webp";
export const AUDIO_MAX_BYTES = 15 * 1024 * 1024;

export function uid(prefix = "id") {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function defaultClip(partial: Partial<TimelineClip> = {}): TimelineClip {
  return {
    id: uid("clip"),
    assetId: null,
    start: 0,
    inPoint: 0,
    outPoint: 3,
    speed: 1,
    volume: 1,
    opacity: 1,
    fadeIn: 0,
    fadeOut: 0,
    scale: 1,
    brightness: 0,
    contrast: 1,
    saturation: 1,
    blur: 0,
    transition: "none",
    transitionDuration: 0.4,
    loop: false,
    text: "",
    style: { ...DEFAULT_STYLE },
    ...partial,
  };
}

export function defaultTracks(isEn: boolean): Track[] {
  return [
    { id: "video", kind: "video", name: isEn ? "Video" : "Vidéo", locked: false, hidden: false, muted: false, clips: [] },
    { id: "image", kind: "image", name: isEn ? "Images" : "Images", locked: false, hidden: false, muted: false, clips: [] },
    { id: "voice", kind: "voice", name: isEn ? "Voiceover" : "Voix off", locked: false, hidden: false, muted: false, clips: [] },
    { id: "music", kind: "music", name: isEn ? "Music" : "Musique", locked: false, hidden: false, muted: false, clips: [] },
    { id: "subtitle", kind: "subtitle", name: isEn ? "Subtitles" : "Sous-titres", locked: false, hidden: false, muted: false, clips: [] },
  ];
}

export function emptyDoc(isEn: boolean): EditorDoc {
  return {
    version: 1,
    title: isEn ? "Untitled edit" : "Montage sans titre",
    generationId: null,
    projectId: null,
    ratio: "9:16",
    resolution: "1080p",
    fps: 30,
    assets: [],
    tracks: defaultTracks(isEn),
  };
}
