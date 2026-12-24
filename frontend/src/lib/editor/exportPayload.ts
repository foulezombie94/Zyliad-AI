import { timelineDuration } from "@/lib/editor/timeline";
import type { EditorDoc } from "@/lib/editor/types";

export function toExportTimeline(doc: EditorDoc) {
  return {
    ratio: doc.ratio,
    resolution: doc.resolution,
    fps: doc.fps,
    duration: timelineDuration(doc),
    assets: doc.assets.map((asset) => ({
      id: asset.id,
      kind: asset.kind,
      asset_id: asset.assetId ?? null,
      upload_id: asset.uploadId ?? null,
    })),
    tracks: doc.tracks.map((track) => ({
      kind: track.kind,
      hidden: track.hidden,
      muted: track.muted,
      clips: track.clips.map((clip) => ({
        id: clip.id,
        asset_id: clip.assetId,
        start: clip.start,
        in_point: clip.inPoint,
        out_point: clip.outPoint,
        speed: clip.speed,
        volume: clip.volume,
        opacity: clip.opacity,
        fade_in: clip.fadeIn,
        fade_out: clip.fadeOut,
        scale: clip.scale,
        brightness: clip.brightness,
        contrast: clip.contrast,
        saturation: clip.saturation,
        blur: clip.blur,
        transition: clip.transition,
        transition_duration: clip.transitionDuration,
        loop_audio: clip.loop,
        text: clip.text,
        style: clip.style,
      })),
    })),
  };
}
