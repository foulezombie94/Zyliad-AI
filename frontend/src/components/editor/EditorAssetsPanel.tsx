"use client";

import { Music, Plus, Subtitles, Upload } from "lucide-react";
import { AUDIO_ACCEPT, MEDIA_ACCEPT } from "@/lib/editor/defaults";
import type { TransitionKind } from "@/lib/editor/types";
import { cn } from "@/lib/utils";
import type { EditorController } from "@/components/editor/editorController";

export function EditorAssetsPanel({ editor }: { editor: EditorController }) {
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
        <aside className={cn("min-h-0 flex-col overflow-hidden border-r border-[#e5e7eb] bg-white", mobilePane === "media" ? "flex" : "hidden lg:flex")}>
          <div className="flex gap-1 p-2">
            {(["media", "audio", "subs", "fx"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setAssetTab(tab)}
                className={cn("h-7 flex-1 rounded-md text-[10px]", assetTab === tab ? "bg-[#2563eb] text-white" : "bg-[#f3f4f6]")}
              >
                {tab === "media" ? (isEn ? "Media" : "Médias") : tab === "audio" ? "Audio" : tab === "subs" ? (isEn ? "Text" : "Texte") : "FX"}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-2 pb-2">
            {assetTab === "media" ? (
              <>
                <button type="button" onClick={() => fileRef.current?.click()} className="flex h-8 w-full items-center justify-center gap-1 rounded-lg bg-[#2563eb] text-xs text-white">
                  <Upload size={13} />
                  {isEn ? "Import video / image" : "Importer vidéo / image"}
                </button>
                <input ref={fileRef} type="file" accept={MEDIA_ACCEPT} multiple className="hidden" onChange={(event) => event.target.files && void importFiles(event.target.files, false)} />
                <div
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (event.dataTransfer.files.length) void importFiles(event.dataTransfer.files, false);
                  }}
                  className="rounded-lg border border-dashed border-[#d1d5db] px-2 py-3 text-center text-[11px] text-[#6b7280]"
                >
                  {isEn ? "Drop files here" : "Dépose les fichiers ici"}
                </div>
                {projects.length > 0 ? (
                  <select
                    className="h-8 w-full rounded-lg border border-[#e5e7eb] px-2 text-xs"
                    value={doc.projectId ?? ""}
                    onChange={(event) => {
                      const project = projects.find((item) => item.id === event.target.value);
                      if (project) void openProject(project);
                    }}
                  >
                    <option value="">{isEn ? "Open a project" : "Ouvrir un projet"}</option>
                    {projects.map((project) => (
                      <option key={project.id} value={project.id}>{project.title}</option>
                    ))}
                  </select>
                ) : (
                  <p className="text-[11px] text-[#6b7280]">{isEn ? "No ready film yet. Import media to start." : "Aucun film prêt. Importe des médias pour commencer."}</p>
                )}
                {doc.assets.filter((asset) => asset.kind !== "audio").map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    draggable
                    onDragStart={(event) => event.dataTransfer.setData("asset-id", asset.id)}
                    onClick={() => setSelectedAssetId(asset.id)}
                    className={cn("flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left", selectedAssetId === asset.id ? "border-[#2563eb]" : "border-[#e5e7eb]")}
                  >
                    <div className="grid h-10 w-10 place-items-center overflow-hidden rounded bg-[#f3f4f6]">
                      {asset.kind === "image" ? <img src={asset.url} alt="" className="h-full w-full object-cover" /> : <video src={asset.url} className="h-full w-full object-cover" />}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs">{asset.name}</p>
                      <p className="text-[10px] text-[#6b7280]">{asset.duration.toFixed(1)}s</p>
                    </div>
                  </button>
                ))}
                {selectedAsset && selectedAsset.kind !== "audio" ? (
                  <button
                    type="button"
                    onClick={() => addAssetToTrack(selectedAsset, selectedAsset.kind === "image" ? "image" : "video")}
                    className="h-8 w-full rounded-lg border border-[#e5e7eb] text-xs"
                  >
                    {isEn ? "Add to timeline" : "Ajouter à la timeline"}
                  </button>
                ) : null}
              </>
            ) : null}

            {assetTab === "audio" ? (
              <>
                <button type="button" onClick={() => audioFileRef.current?.click()} className="flex h-8 w-full items-center justify-center gap-1 rounded-lg bg-[#2563eb] text-xs text-white">
                  <Music size={13} />
                  {isEn ? "Import audio" : "Importer un audio"}
                </button>
                <input ref={audioFileRef} type="file" accept={AUDIO_ACCEPT} multiple className="hidden" onChange={(event) => event.target.files && void importFiles(event.target.files, true)} />
                <p className="text-[11px] text-[#6b7280]">{isEn ? "MP3, WAV, M4A, AAC, OGG · 15 MB max" : "MP3, WAV, M4A, AAC, OGG · 15 Mo max"}</p>
                {doc.assets.filter((asset) => asset.kind === "audio").map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    draggable
                    onDragStart={(event) => event.dataTransfer.setData("asset-id", asset.id)}
                    onClick={() => setSelectedAssetId(asset.id)}
                    className={cn("w-full rounded-lg border px-2 py-1.5 text-left", selectedAssetId === asset.id ? "border-[#2563eb]" : "border-[#e5e7eb]")}
                  >
                    <p className="truncate text-xs">{asset.name}</p>
                    <p className="text-[10px] text-[#6b7280]">{asset.duration.toFixed(1)}s</p>
                  </button>
                ))}
                {selectedAsset?.kind === "audio" ? (
                  <div className="grid grid-cols-2 gap-1">
                    <button type="button" onClick={() => addAssetToTrack(selectedAsset, "voice")} className="h-8 rounded-lg border border-[#e5e7eb] text-[11px]">{isEn ? "Voice" : "Voix"}</button>
                    <button type="button" onClick={() => addAssetToTrack(selectedAsset, "music")} className="h-8 rounded-lg border border-[#e5e7eb] text-[11px]">{isEn ? "Music" : "Musique"}</button>
                  </div>
                ) : null}
              </>
            ) : null}

            {assetTab === "subs" ? (
              <>
                <button type="button" onClick={addSubtitle} className="flex h-8 w-full items-center justify-center gap-1 rounded-lg bg-[#2563eb] text-xs text-white">
                  <Plus size={13} />
                  {isEn ? "Add subtitle" : "Ajouter un sous-titre"}
                </button>
                <button type="button" onClick={() => srtRef.current?.click()} className="flex h-8 w-full items-center justify-center gap-1 rounded-lg border border-[#e5e7eb] text-xs">
                  <Subtitles size={13} />
                  {isEn ? "Import SRT" : "Importer un SRT"}
                </button>
                <input ref={srtRef} type="file" accept=".srt,text/plain" className="hidden" onChange={(event) => event.target.files?.[0] && void importSrt(event.target.files[0])} />
              </>
            ) : null}

            {assetTab === "fx" ? (
              <div className="space-y-2">
                <p className="text-[11px] text-[#6b7280]">{isEn ? "Applied to the selected clip. Preview is live; export uses FFmpeg." : "Appliqué au plan sélectionné. Aperçu immédiat, export FFmpeg."}</p>
                {(["fade", "dissolve", "wipe", "zoom"] as TransitionKind[]).map((kind) => (
                  <button key={kind} type="button" onClick={() => applyTransition(kind)} className="h-8 w-full rounded-lg border border-[#e5e7eb] text-xs capitalize">
                    {kind}
                  </button>
                ))}
                <button type="button" onClick={() => applyEffect({ brightness: 0.08 })} className="h-8 w-full rounded-lg border border-[#e5e7eb] text-xs">{isEn ? "Brightness +" : "Luminosité +"}</button>
                <button type="button" onClick={() => applyEffect({ contrast: 1.15 })} className="h-8 w-full rounded-lg border border-[#e5e7eb] text-xs">{isEn ? "Contrast +" : "Contraste +"}</button>
                <button type="button" onClick={() => applyEffect({ saturation: 1.2 })} className="h-8 w-full rounded-lg border border-[#e5e7eb] text-xs">{isEn ? "Saturation +" : "Saturation +"}</button>
                <button type="button" onClick={() => applyEffect({ blur: 2 })} className="h-8 w-full rounded-lg border border-[#e5e7eb] text-xs">{isEn ? "Blur" : "Flou"}</button>
                <button type="button" onClick={() => applyEffect({ brightness: 0, contrast: 1, saturation: 1, blur: 0, transition: "none" })} className="h-8 w-full rounded-lg border border-[#e5e7eb] text-xs">{isEn ? "Reset effects" : "Réinitialiser"}</button>
              </div>
            ) : null}
          </div>
        </aside>
    </>
  );
}
