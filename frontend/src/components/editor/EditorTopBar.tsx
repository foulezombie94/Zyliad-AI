"use client";

import Link from "next/link";
import { ArrowLeft, Redo2, Undo2 } from "lucide-react";
import type { EditorDoc, Ratio } from "@/lib/editor/types";
import type { EditorController } from "@/components/editor/editorController";

export function EditorTopBar({ editor }: { editor: EditorController }) {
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
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[#e5e7eb] bg-white px-3 py-2">
        <Link href="/studio" className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs text-[#374151] hover:bg-[#f3f4f6]">
          <ArrowLeft size={14} />
          {isEn ? "Back" : "Retour"}
        </Link>
        <input
          value={doc.title}
          onChange={(event) => commit({ ...doc, title: event.target.value })}
          className="h-8 min-w-[140px] flex-1 rounded-lg border border-[#e5e7eb] bg-white px-2 text-sm outline-none focus:border-[#2563eb]"
        />
        <span className="text-[11px] text-[#6b7280]">
          {saveState === "saving" ? (isEn ? "Saving…" : "Enregistrement…") : saveState === "dirty" ? (isEn ? "Unsaved" : "Modifié") : isEn ? "Saved" : "Enregistré"}
        </span>
        <button type="button" onClick={undo} disabled={past.length === 0} className="grid h-8 w-8 place-items-center rounded-lg border border-[#e5e7eb] bg-white disabled:opacity-40" aria-label={isEn ? "Undo" : "Annuler"}>
          <Undo2 size={14} />
        </button>
        <button type="button" onClick={redo} disabled={future.length === 0} className="grid h-8 w-8 place-items-center rounded-lg border border-[#e5e7eb] bg-white disabled:opacity-40" aria-label={isEn ? "Redo" : "Rétablir"}>
          <Redo2 size={14} />
        </button>
        <select value={doc.ratio} onChange={(event) => commit({ ...doc, ratio: event.target.value as Ratio })} className="h-8 rounded-lg border border-[#e5e7eb] bg-white px-2 text-xs">
          <option value="9:16">9:16</option>
          <option value="16:9">16:9</option>
          <option value="1:1">1:1</option>
          <option value="4:5">4:5</option>
        </select>
        <select value={doc.resolution} onChange={(event) => commit({ ...doc, resolution: event.target.value as EditorDoc["resolution"] })} className="h-8 rounded-lg border border-[#e5e7eb] bg-white px-2 text-xs">
          <option value="720p">720p</option>
          <option value="1080p">1080p</option>
        </select>
        <select value={doc.fps} onChange={(event) => commit({ ...doc, fps: Number(event.target.value) as 24 | 30 })} className="h-8 rounded-lg border border-[#e5e7eb] bg-white px-2 text-xs">
          <option value={24}>24 fps</option>
          <option value={30}>30 fps</option>
        </select>
        <button
          type="button"
          onClick={() => void startExport()}
          disabled={duration < 0.2 || exporting}
          className="inline-flex h-8 items-center rounded-lg bg-[#2563eb] px-3 text-xs font-medium text-white hover:bg-[#1d4ed8] disabled:opacity-50"
        >
          {exporting ? (isEn ? "Exporting…" : "Export…") : isEn ? "Export" : "Exporter"}
        </button>
      </header>
    </>
  );
}
