"use client";

import { Copy, Eye, EyeOff, Lock, Magnet, Scissors, Trash2, Unlock, Volume2, VolumeX, ZoomIn } from "lucide-react";
import { EditorWaveformCanvas } from "@/components/editor/EditorWaveformCanvas";
import { clipDuration, findAsset, MAX_TIMELINE_TICKS, snapTime } from "@/lib/editor/timeline";
import { cn } from "@/lib/utils";
import type { EditorController } from "@/components/editor/editorController";

export function EditorTimeline({ editor }: { editor: EditorController }) {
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
  return (
    <>

      <div className="shrink-0 border-t border-[#e5e7eb] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
          <div className="flex items-center gap-1">
            <button type="button" onClick={splitSelected} className="inline-flex h-7 items-center gap-1 rounded-md border border-[#e5e7eb] px-2 text-[11px]"><Scissors size={12} />{isEn ? "Split" : "Couper"}</button>
            <button type="button" onClick={duplicateSelected} className="inline-flex h-7 items-center gap-1 rounded-md border border-[#e5e7eb] px-2 text-[11px]"><Copy size={12} />{isEn ? "Duplicate" : "Dupliquer"}</button>
            <button type="button" onClick={deleteSelected} className="inline-flex h-7 items-center gap-1 rounded-md border border-[#e5e7eb] px-2 text-[11px]"><Trash2 size={12} />{isEn ? "Delete" : "Supprimer"}</button>
            <button type="button" onClick={() => setMagnet((current) => !current)} className={cn("inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px]", magnet ? "border-[#2563eb] text-[#2563eb]" : "border-[#e5e7eb]")}>
              <Magnet size={12} />
              {isEn ? "Snap" : "Aimant"}
            </button>
          </div>
          <label className="flex items-center gap-2 text-[11px] text-[#6b7280]">
            <ZoomIn size={12} />
            <input type="range" min={24} max={140} value={zoom} onChange={(event) => setZoom(Number(event.target.value))} />
          </label>
        </div>
        <div
          ref={timelineRef}
          className="overflow-x-auto px-3 pb-3"
          onPointerDown={(event) => seekFromClientX(event.clientX)}
        >
          <div className="relative" style={{ width: timelineWidth }}>
            <div className="mb-1 ml-[92px] h-5 border-b border-[#e5e7eb]">
              {Array.from({ length: Math.min(MAX_TIMELINE_TICKS, Math.ceil(duration) + 1) }).map((_, second) => (
                <span key={second} className="absolute font-mono text-[9px] text-[#9ca3af]" style={{ left: 92 + second * zoom }}>{second}s</span>
              ))}
            </div>
            {doc.tracks.map((track) => (
              <div
                key={track.id}
                className="mb-1 grid grid-cols-[84px_minmax(0,1fr)] items-center gap-2"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  const assetId = event.dataTransfer.getData("asset-id");
                  const asset = doc.assets.find((item) => item.id === assetId);
                  if (!asset) return;
                  const rect = (event.currentTarget.querySelector("[data-lane]") as HTMLElement | null)?.getBoundingClientRect();
                  const start = rect ? Math.max(0, (event.clientX - rect.left) / zoom) : playhead;
                  addAssetToTrack(asset, track.kind, snapTime(doc, start, playhead, magnet));
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[10px] text-[#6b7280]">{track.name}</span>
                  <span className="flex">
                    <button type="button" onClick={() => commit((current) => ({ ...current, tracks: current.tracks.map((item) => item.id === track.id ? { ...item, hidden: !item.hidden } : item) }))} className="p-0.5 text-[#6b7280]">
                      {track.hidden ? <EyeOff size={11} /> : <Eye size={11} />}
                    </button>
                    <button type="button" onClick={() => commit((current) => ({ ...current, tracks: current.tracks.map((item) => item.id === track.id ? { ...item, locked: !item.locked } : item) }))} className="p-0.5 text-[#6b7280]">
                      {track.locked ? <Lock size={11} /> : <Unlock size={11} />}
                    </button>
                    {track.kind !== "subtitle" && track.kind !== "image" ? (
                      <button type="button" onClick={() => commit((current) => ({ ...current, tracks: current.tracks.map((item) => item.id === track.id ? { ...item, muted: !item.muted } : item) }))} className="p-0.5 text-[#6b7280]">
                        {track.muted ? <VolumeX size={11} /> : <Volume2 size={11} />}
                      </button>
                    ) : null}
                  </span>
                </div>
                <div data-lane className={cn("relative h-10 rounded-md bg-[#f3f4f6]", track.hidden && "opacity-40")}>
                  {track.clips.map((clip) => {
                    const asset = findAsset(doc, clip.assetId);
                    return (
                      <div
                        key={clip.id}
                        onPointerDown={(event) => onClipPointerDown(event, clip, "move")}
                        onPointerMove={onClipPointerMove}
                        onPointerUp={onClipPointerUp}
                        className={cn(
                          "absolute top-1 h-8 overflow-hidden rounded px-1.5 text-left text-[10px] text-white",
                          track.kind === "video" && "bg-[#2563eb]",
                          track.kind === "image" && "bg-[#0ea5e9]",
                          track.kind === "voice" && "bg-[#059669]",
                          track.kind === "music" && "bg-[#7c3aed]",
                          track.kind === "subtitle" && "bg-[#d97706]",
                          selectedClipId === clip.id && "ring-2 ring-[#1d4ed8]",
                        )}
                        style={{ left: clip.start * zoom, width: Math.max(18, clipDuration(clip) * zoom - 2) }}
                      >
                        <span
                          className="absolute inset-y-0 left-0 w-1.5 cursor-ew-resize bg-white/40"
                          onPointerDown={(event) => onClipPointerDown(event, clip, "in")}
                        />
                        <span className="block truncate pt-1">{track.kind === "subtitle" ? clip.text : asset?.name ?? clip.text}</span>
                        {asset?.kind === "audio" && waveforms[asset.id] ? (
                          <EditorWaveformCanvas peaks={waveforms[asset.id]} />
                        ) : null}
                        <span
                          className="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize bg-white/40"
                          onPointerDown={(event) => onClipPointerDown(event, clip, "out")}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
            <span className="pointer-events-none absolute top-0 bottom-0 w-px bg-[#ef4444]" style={{ left: 92 + playhead * zoom }} />
          </div>
        </div>
      </div>
    </>
  );
}
