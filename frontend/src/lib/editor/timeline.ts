import { uid } from "@/lib/editor/defaults";
import type { EditorDoc, MediaAsset, TimelineClip, Track, TrackKind } from "@/lib/editor/types";

export const MAX_TIMELINE_SECONDS = 600;
export const MAX_TIMELINE_TICKS = MAX_TIMELINE_SECONDS + 1;

export function clampClipStart(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(MAX_TIMELINE_SECONDS, Math.max(0, value));
}

export function clipDuration(clip: TimelineClip) {
  return Math.max(0.1, (clip.outPoint - clip.inPoint) / Math.max(0.25, clip.speed));
}

export function clipEnd(clip: TimelineClip) {
  return clip.start + clipDuration(clip);
}

export function timelineDuration(doc: EditorDoc) {
  let max = 0;
  for (const track of doc.tracks) {
    for (const clip of track.clips) max = Math.max(max, clipEnd(clip));
  }
  return Math.min(MAX_TIMELINE_SECONDS, Math.max(0.1, max));
}

export function formatTimecode(seconds: number, fps = 30) {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  const whole = Math.floor(rest);
  const frames = Math.floor((rest - whole) * fps);
  return `${String(minutes).padStart(2, "0")}:${String(whole).padStart(2, "0")}:${String(frames).padStart(2, "0")}`;
}

export function findClip(doc: EditorDoc, clipId: string | null) {
  if (!clipId) return null;
  for (const track of doc.tracks) {
    const clip = track.clips.find((item) => item.id === clipId);
    if (clip) return { track, clip };
  }
  return null;
}

export function findAsset(doc: EditorDoc, assetId: string | null) {
  if (!assetId) return null;
  return doc.assets.find((asset) => asset.id === assetId) ?? null;
}

export function visualAt(doc: EditorDoc, time: number) {
  const order: TrackKind[] = ["image", "video"];
  for (const kind of order) {
    const track = doc.tracks.find((item) => item.kind === kind && !item.hidden);
    if (!track) continue;
    const clip = [...track.clips]
      .sort((a, b) => a.start - b.start)
      .find((item) => time >= item.start && time < clipEnd(item));
    if (clip) return { track, clip, offset: (time - clip.start) * clip.speed };
  }
  return null;
}

export function subtitleAt(doc: EditorDoc, time: number) {
  const track = doc.tracks.find((item) => item.kind === "subtitle" && !item.hidden);
  if (!track) return null;
  return track.clips.find((clip) => time >= clip.start && time < clipEnd(clip)) ?? null;
}

export function audioClipsAt(doc: EditorDoc, time: number) {
  const items: Array<{ track: Track; clip: TimelineClip; asset: MediaAsset | null }> = [];
  for (const track of doc.tracks) {
    if (track.muted || track.hidden) continue;
    if (!["video", "voice", "music"].includes(track.kind)) continue;
    for (const clip of track.clips) {
      if (time >= clip.start && time < clipEnd(clip)) {
        items.push({ track, clip, asset: findAsset(doc, clip.assetId) });
      }
    }
  }
  return items;
}

export function snapTime(doc: EditorDoc, time: number, playhead: number, enabled: boolean, threshold = 0.12) {
  if (!enabled) return Math.max(0, time);
  const points = [0, playhead];
  for (const track of doc.tracks) {
    for (const clip of track.clips) {
      points.push(clip.start, clipEnd(clip));
    }
  }
  let best = time;
  let dist = threshold;
  for (const point of points) {
    const delta = Math.abs(point - time);
    if (delta < dist) {
      dist = delta;
      best = point;
    }
  }
  return clampClipStart(best);
}

export function splitClip(clip: TimelineClip, timelineTime: number): [TimelineClip, TimelineClip] | null {
  const offset = timelineTime - clip.start;
  const duration = clipDuration(clip);
  if (offset < 0.12 || offset > duration - 0.12) return null;
  const cut = clip.inPoint + offset * clip.speed;
  return [
    { ...clip, id: uid("clip"), outPoint: cut, fadeOut: 0 },
    { ...clip, id: uid("clip"), start: timelineTime, inPoint: cut, fadeIn: 0 },
  ];
}
