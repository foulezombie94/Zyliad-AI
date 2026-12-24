import { DEFAULT_STYLE, defaultClip, uid } from "@/lib/editor/defaults";
import { MAX_TIMELINE_SECONDS } from "@/lib/editor/timeline";
import type { TimelineClip } from "@/lib/editor/types";

export const SRT_MAX_BYTES = 256 * 1024;
export const SRT_MAX_CUES = 200;

function parseStamp(value: string) {
  const match = value.trim().replace(",", ".").match(/(\d+):(\d+):(\d+)(?:\.(\d+))?/);
  if (!match) return 0;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const fraction = Number(`0.${match[4] ?? "0"}`);
  return hours * 3600 + minutes * 60 + seconds + fraction;
}

export function parseSrt(source: string): TimelineClip[] {
  if (source.length > SRT_MAX_BYTES) return [];
  const blocks = source.replace(/\r/g, "").split(/\n\s*\n/);
  const clips: TimelineClip[] = [];
  for (const block of blocks) {
    if (clips.length >= SRT_MAX_CUES) break;
    const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
    const timing = lines.find((line) => line.includes("-->"));
    if (!timing) continue;
    const [startRaw, endRaw] = timing.split("-->");
    const start = Math.min(MAX_TIMELINE_SECONDS, parseStamp(startRaw ?? "0"));
    const end = Math.min(MAX_TIMELINE_SECONDS, parseStamp(endRaw ?? "0"));
    const text = lines.slice(lines.indexOf(timing) + 1).join("\n").trim();
    if (!text || end <= start) continue;
    clips.push(
      defaultClip({
        id: uid("sub"),
        start,
        inPoint: 0,
        outPoint: Math.max(0.2, end - start),
        text,
        style: { ...DEFAULT_STYLE },
      }),
    );
  }
  return clips;
}
