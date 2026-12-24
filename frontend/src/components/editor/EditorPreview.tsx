"use client";

import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { sanitizeSubtitleStyle } from "@/lib/editor/document";
import { ratioClass } from "@/lib/editor/preview";
import { findAsset, formatTimecode } from "@/lib/editor/timeline";
import { cn } from "@/lib/utils";
import type { EditorController } from "@/components/editor/editorController";

export function EditorPreview({ editor }: { editor: EditorController }) {
  const {
    isEn, projects, doc, past, future, selectedClipId, selectedAssetId, setSelectedAssetId,
    playhead, setPlayhead, playing, setPlaying, volume, setVolume, mutedPreview, setMutedPreview,
    zoom, setZoom, magnet, setMagnet, saveState, error, mobilePane, setMobilePane, assetTab, setAssetTab,
    exportJob, downloadUrl, waveforms, videoRef, imageRef, audioRefs, timelineRef, fileRef, audioFileRef, srtRef,
    duration, selected, visual, subtitle, commit, undo, redo, openProject, updateClip, addAssetToTrack,
    importFiles, addSubtitle, importSrt, applyTransition, applyEffect, splitSelected, duplicateSelected,
    deleteSelected, seekFromClientX, onClipPointerDown, onClipPointerMove, onClipPointerUp,
    startExport, cancelExport, retryExport, selectedAsset, exporting, previewStyle, timelineWidth,
  } = editor;
  const subtitleStyle = subtitle ? sanitizeSubtitleStyle(subtitle.style) : null;
  return (
    <>
        <section className={cn("min-h-0 flex-col bg-[#eef1f4]", mobilePane === "preview" ? "flex" : "hidden lg:flex")}>
          <div className="relative flex min-h-0 flex-1 items-center justify-center p-3">
            <div className={cn("relative overflow-hidden rounded-xl bg-black shadow-sm ring-1 ring-[#e5e7eb]", ratioClass(doc.ratio), doc.ratio === "16:9" ? "w-full max-w-3xl" : "h-full max-h-full")}>
              {visual?.track.kind === "video" ? (
                <video ref={videoRef} className="h-full w-full object-contain" playsInline preload="metadata" />
              ) : visual?.track.kind === "image" ? (
                <img ref={imageRef} src={findAsset(doc, visual.clip.assetId)?.url} alt="" className="h-full w-full object-contain" style={previewStyle} />
              ) : (
                <div className="grid h-full min-h-[180px] place-items-center text-xs text-white/70">
                  {isEn ? "Add media to preview" : "Ajoute un média pour prévisualiser"}
                </div>
              )}
              {visual?.track.kind === "video" ? <div className="pointer-events-none absolute inset-0" style={previewStyle} /> : null}
              {subtitle && subtitleStyle && !doc.tracks.find((track) => track.kind === "subtitle")?.hidden ? (
                <p
                  className={cn(
                    "absolute inset-x-4 text-center font-medium",
                    subtitleStyle.position === "top" && "top-4",
                    subtitleStyle.position === "center" && "top-1/2 -translate-y-1/2",
                    subtitleStyle.position === "bottom" && "bottom-4",
                  )}
                  style={{
                    fontFamily: subtitleStyle.font,
                    fontSize: subtitleStyle.size,
                    color: subtitleStyle.color,
                    textShadow: `0 0 2px ${subtitleStyle.outline}, 0 1px 2px ${subtitleStyle.outline}`,
                    background: subtitleStyle.background || "transparent",
                  }}
                >
                  {subtitle.text}
                </p>
              ) : null}
            </div>
            {doc.tracks.flatMap((track) => track.clips).map((clip) => (
              <audio key={clip.id} ref={(node) => { audioRefs.current[clip.id] = node; }} className="hidden" />
            ))}
          </div>
          <div className="flex shrink-0 items-center justify-center gap-2 border-t border-[#e5e7eb] bg-white px-3 py-2">
            <button type="button" onClick={() => { setPlayhead(0); setPlaying(false); }} className="grid h-8 w-8 place-items-center rounded-lg border border-[#e5e7eb]">
              <span className="text-[10px]">0</span>
            </button>
            <button type="button" onClick={() => setPlaying((current) => !current)} className="grid h-8 w-8 place-items-center rounded-lg bg-[#2563eb] text-white">
              {playing ? <Pause size={14} /> : <Play size={14} />}
            </button>
            <span className="font-mono text-[11px] text-[#374151]">{formatTimecode(playhead, doc.fps)} / {formatTimecode(duration, doc.fps)}</span>
            <button type="button" onClick={() => setMutedPreview((current) => !current)} className="grid h-8 w-8 place-items-center rounded-lg border border-[#e5e7eb]">
              {mutedPreview ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>
            <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(event) => setVolume(Number(event.target.value))} className="w-20" />
          </div>
        </section>
    </>
  );
}
