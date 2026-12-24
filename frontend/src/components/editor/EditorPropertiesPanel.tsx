"use client";

import { Copy, Download, Scissors, Trash2 } from "lucide-react";
import { clampClipStart, clipDuration } from "@/lib/editor/timeline";
import type { TimelineClip } from "@/lib/editor/types";
import { cn } from "@/lib/utils";
import type { EditorController } from "@/components/editor/editorController";

export function EditorPropertiesPanel({ editor }: { editor: EditorController }) {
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
        <aside className={cn("min-h-0 overflow-y-auto border-l border-[#e5e7eb] bg-white p-3", mobilePane === "props" ? "block" : "hidden lg:block")}>
          <p className="text-sm font-medium">{isEn ? "Properties" : "Réglages"}</p>
          {selected ? (
            <div className="mt-3 space-y-2 text-xs">
              <p className="text-[#6b7280]">{selected.track.name}</p>
              {selected.track.kind === "subtitle" ? (
                <>
                  <textarea value={selected.clip.text} onChange={(event) => updateClip(selected.clip.id, { text: event.target.value })} className="h-20 w-full rounded-lg border border-[#e5e7eb] p-2" />
                  <label className="block">{isEn ? "Font" : "Police"}
                    <select value={selected.clip.style.font} onChange={(event) => updateClip(selected.clip.id, { style: { ...selected.clip.style, font: event.target.value } })} className="mt-1 h-8 w-full rounded-lg border border-[#e5e7eb] px-2">
                      <option>Arial</option>
                      <option>Georgia</option>
                      <option>Verdana</option>
                      <option>Impact</option>
                    </select>
                  </label>
                  <label className="block">{isEn ? "Size" : "Taille"}
                    <input type="range" min={16} max={64} value={selected.clip.style.size} onChange={(event) => updateClip(selected.clip.id, { style: { ...selected.clip.style, size: Number(event.target.value) } })} className="w-full" />
                  </label>
                  <label className="flex items-center justify-between">{isEn ? "Color" : "Couleur"}<input type="color" value={selected.clip.style.color} onChange={(event) => updateClip(selected.clip.id, { style: { ...selected.clip.style, color: event.target.value } })} /></label>
                  <label className="flex items-center justify-between">{isEn ? "Outline" : "Contour"}<input type="color" value={selected.clip.style.outline} onChange={(event) => updateClip(selected.clip.id, { style: { ...selected.clip.style, outline: event.target.value } })} /></label>
                  <label className="flex items-center justify-between">{isEn ? "Background" : "Fond"}<input type="color" value={selected.clip.style.background || "#000000"} onChange={(event) => updateClip(selected.clip.id, { style: { ...selected.clip.style, background: event.target.value } })} /></label>
                  <select value={selected.clip.style.position} onChange={(event) => updateClip(selected.clip.id, { style: { ...selected.clip.style, position: event.target.value as TimelineClip["style"]["position"] } })} className="h-8 w-full rounded-lg border border-[#e5e7eb] px-2">
                    <option value="top">{isEn ? "Top" : "Haut"}</option>
                    <option value="center">{isEn ? "Center" : "Centre"}</option>
                    <option value="bottom">{isEn ? "Bottom" : "Bas"}</option>
                  </select>
                </>
              ) : null}
              <label className="block">{isEn ? "Start" : "Début"}
                <input type="number" step={0.1} value={Number(selected.clip.start.toFixed(2))} onChange={(event) => updateClip(selected.clip.id, { start: clampClipStart(Number(event.target.value)) })} className="mt-1 h-8 w-full rounded-lg border border-[#e5e7eb] px-2" />
              </label>
              <label className="block">{isEn ? "Duration" : "Durée"}
                <input type="number" step={0.1} value={Number(clipDuration(selected.clip).toFixed(2))} onChange={(event) => updateClip(selected.clip.id, { outPoint: selected.clip.inPoint + Math.max(0.12, Number(event.target.value)) * selected.clip.speed })} className="mt-1 h-8 w-full rounded-lg border border-[#e5e7eb] px-2" />
              </label>
              {selected.track.kind !== "subtitle" ? (
                <>
                  <label className="block">{isEn ? "Volume" : "Volume"}
                    <input type="range" min={0} max={1.5} step={0.05} value={selected.clip.volume} onChange={(event) => updateClip(selected.clip.id, { volume: Number(event.target.value) })} className="w-full" />
                  </label>
                  <label className="block">{isEn ? "Speed" : "Vitesse"}
                    <input type="range" min={0.5} max={2} step={0.05} value={selected.clip.speed} onChange={(event) => updateClip(selected.clip.id, { speed: Number(event.target.value) })} className="w-full" />
                  </label>
                  <label className="block">{isEn ? "Scale" : "Échelle"}
                    <input type="range" min={0.5} max={2} step={0.05} value={selected.clip.scale} onChange={(event) => updateClip(selected.clip.id, { scale: Number(event.target.value) })} className="w-full" />
                  </label>
                  <label className="block">{isEn ? "Opacity" : "Opacité"}
                    <input type="range" min={0} max={1} step={0.05} value={selected.clip.opacity} onChange={(event) => updateClip(selected.clip.id, { opacity: Number(event.target.value) })} className="w-full" />
                  </label>
                  <label className="block">{isEn ? "Fade in" : "Fondu entrée"}
                    <input type="range" min={0} max={2} step={0.05} value={selected.clip.fadeIn} onChange={(event) => updateClip(selected.clip.id, { fadeIn: Number(event.target.value) })} className="w-full" />
                  </label>
                  <label className="block">{isEn ? "Fade out" : "Fondu sortie"}
                    <input type="range" min={0} max={2} step={0.05} value={selected.clip.fadeOut} onChange={(event) => updateClip(selected.clip.id, { fadeOut: Number(event.target.value) })} className="w-full" />
                  </label>
                </>
              ) : (
                <label className="block">{isEn ? "Duration" : "Durée"}
                  <input type="number" step={0.1} value={Number(clipDuration(selected.clip).toFixed(2))} onChange={(event) => updateClip(selected.clip.id, { outPoint: Math.max(0.2, Number(event.target.value)) })} className="mt-1 h-8 w-full rounded-lg border border-[#e5e7eb] px-2" />
                </label>
              )}
              {selected.track.kind === "music" ? (
                <label className="flex items-center justify-between">{isEn ? "Loop" : "Boucle"}
                  <input type="checkbox" checked={selected.clip.loop} onChange={(event) => updateClip(selected.clip.id, { loop: event.target.checked })} />
                </label>
              ) : null}
              <div className="grid grid-cols-3 gap-1 pt-1">
                <button type="button" onClick={splitSelected} className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#e5e7eb]"><Scissors size={12} /></button>
                <button type="button" onClick={duplicateSelected} className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#e5e7eb]"><Copy size={12} /></button>
                <button type="button" onClick={deleteSelected} className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#e5e7eb]"><Trash2 size={12} /></button>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-xs text-[#6b7280]">{isEn ? "Select a clip on the timeline." : "Sélectionne un plan sur la timeline."}</p>
          )}

          {exportJob ? (
            <div className="mt-4 rounded-lg border border-[#e5e7eb] p-2 text-xs">
              <p className="font-medium">{isEn ? "Export" : "Export"} · {exportJob.status}</p>
              <div className="mt-2 h-2 overflow-hidden rounded bg-[#e5e7eb]">
                <div className="h-full bg-[#2563eb]" style={{ width: `${Math.round((exportJob.progress || 0) * 100)}%` }} />
              </div>
              <p className="mt-1 text-[#6b7280]">{Math.round((exportJob.progress || 0) * 100)}% · {(exportJob.elapsed_ms / 1000).toFixed(1)}s</p>
              {exportJob.error ? <p className="mt-1 text-[#dc2626]">{exportJob.error}</p> : null}
              {exporting ? <button type="button" onClick={() => void cancelExport()} className="mt-2 h-8 w-full rounded-lg border border-[#e5e7eb]">{exportJob.status === "cancel_requested" ? (isEn ? "Cancelling…" : "Annulation…") : isEn ? "Cancel" : "Annuler"}</button> : null}
              {exportJob.status === "failed" ? <button type="button" onClick={() => void retryExport()} className="mt-2 h-8 w-full rounded-lg bg-[#2563eb] text-white">{isEn ? "Retry" : "Réessayer"}</button> : null}
              {downloadUrl ? (
                <a href={downloadUrl} download className="mt-2 inline-flex h-8 w-full items-center justify-center gap-1 rounded-lg bg-[#2563eb] text-white">
                  <Download size={13} />
                  {isEn ? "Download" : "Télécharger"}
                </a>
              ) : null}
            </div>
          ) : null}
          {error ? <p className="mt-3 text-xs text-[#dc2626]">{error}</p> : null}
        </aside>
    </>
  );
}
