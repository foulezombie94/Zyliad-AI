import { clipDuration } from "@/lib/editor/timeline";
import type { Ratio, TimelineClip } from "@/lib/editor/types";

export function ratioClass(ratio: Ratio) {
  if (ratio === "16:9") return "aspect-video";
  if (ratio === "1:1") return "aspect-square";
  if (ratio === "4:5") return "aspect-[4/5]";
  return "aspect-[9/16]";
}

function cssNumber(value: number, fallback: number) {
  return Number.isFinite(value) ? value : fallback;
}

export function cssFilter(clip: TimelineClip) {
  const brightness = 1 + cssNumber(clip.brightness, 0);
  return `brightness(${brightness}) contrast(${cssNumber(clip.contrast, 1)}) saturate(${cssNumber(clip.saturation, 1)}) blur(${cssNumber(clip.blur, 0)}px)`;
}

export function fadeOpacity(clip: TimelineClip, time: number) {
  const duration = clipDuration(clip);
  const local = time - clip.start;
  let opacity = clip.opacity;
  if (clip.fadeIn > 0 && local < clip.fadeIn) opacity *= Math.max(0, local / clip.fadeIn);
  if (clip.fadeOut > 0 && local > duration - clip.fadeOut) {
    opacity *= Math.max(0, (duration - local) / clip.fadeOut);
  }
  if (clip.transition !== "none" && clip.transitionDuration > 0 && local > duration - clip.transitionDuration) {
    opacity *= Math.max(0, (duration - local) / clip.transitionDuration);
  }
  return Math.max(0, Math.min(1, opacity));
}
