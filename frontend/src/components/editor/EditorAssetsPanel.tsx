"use client";

import { useState } from "react";
import {
  Clapperboard,
  Film,
  Image as ImageIcon,
  Loader2,
  Music,
  Plus,
  Search,
  Subtitles,
  Upload,
  X,
} from "lucide-react";
import { AUDIO_ACCEPT, MEDIA_ACCEPT } from "@/lib/editor/defaults";
import { formatTimecode } from "@/lib/editor/timeline";
import type { AssetFilter, MediaAsset, TrackKind } from "@/lib/editor/types";
import { cn } from "@/lib/utils";
import type { EditorController } from "@/components/editor/editorController";

const FILTERS: Array<{ id: AssetFilter; fr: string; en: string }> = [
  { id: "all", fr: "Tout", en: "All" },
  { id: "video", fr: "Vidéo", en: "Video" },
  { id: "audio", fr: "Audio", en: "Audio" },
  { id: "image", fr: "Image", en: "Image" },
  { id: "text", fr: "Texte", en: "Text" },
];

function shortDuration(seconds: number) {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  return `${minutes}:${rest < 10 ? "0" : ""}${rest.toFixed(1)}`;
}

export function EditorAssetsPanel({ editor }: { editor: EditorController }) {
  const {
    isEn,
    projects,
    doc,
    assetFilter,
    setAssetFilter,
    selectedAssetId,
    setSelectedAssetId,
    selectedAsset,
    fileRef,
    audioFileRef,
    srtRef,
    importFiles,
    addAssetToTrack,
    addSubtitle,
    importSrt,
    openProject,
    loadExample,
    importing,
    mobilePane,
    setMobilePane,
    setSelectedClipId,
    setPlayhead,
  } = editor;
  const [query, setQuery] = useState("");
  const [dragOver, setDragOver] = useState(false);

  const normalizedQuery = query.trim().toLowerCase();
  const assets = doc.assets.filter((asset) => {
    const matchesQuery = !normalizedQuery || asset.name.toLowerCase().includes(normalizedQuery);
    const matchesFilter =
      assetFilter === "all" ||
      (assetFilter === "video" && asset.kind === "video") ||
      (assetFilter === "audio" && asset.kind === "audio") ||
      (assetFilter === "image" && asset.kind === "image");
    return matchesQuery && matchesFilter;
  });

  const subtitleClips = doc.tracks
    .filter((track) => track.kind === "subtitle")
    .flatMap((track) => track.clips)
    .sort((a, b) => a.start - b.start);

  const audioMode = assetFilter === "audio";
  const projectValue = projects.some((project) => project.id === doc.projectId) ? doc.projectId ?? "" : "";

  function openPicker() {
    if (audioMode) audioFileRef.current?.click();
    else fileRef.current?.click();
  }

  function handleDrop(event: React.DragEvent) {
    event.preventDefault();
    setDragOver(false);
    if (event.dataTransfer.files.length > 0) void importFiles(event.dataTransfer.files, audioMode);
  }

  function addToTimeline(asset: MediaAsset, requested?: TrackKind) {
    const kind: TrackKind =
      requested ??
      (asset.kind === "image" ? "image" : asset.kind === "audio" ? (asset.role === "music" ? "music" : "voice") : "video");
    addAssetToTrack(asset, kind);
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
      setMobilePane("preview");
    }
  }

  return (
    <aside
      aria-label={isEn ? "Media library" : "Médiathèque"}
      className={cn(
        "min-h-0 min-w-0 flex-col overflow-hidden border-r border-[var(--ed-line)] bg-[var(--ed-panel)]",
        mobilePane === "media" ? "flex" : "hidden lg:flex",
      )}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) {
          event.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOver(false);
      }}
      onDrop={handleDrop}
    >
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 px-3">
        <p className="text-[13px] font-semibold text-[var(--ed-text)]">{isEn ? "Media" : "Médias"}</p>
        <span className="text-xs tabular-nums text-[var(--ed-muted)]" title={isEn ? "Number of imported media" : "Nombre de médias importés"}>
          {doc.assets.length}
        </span>
      </div>

      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 pb-3 zy-ed-scroll">
        <button
          type="button"
          onClick={openPicker}
          title={
            audioMode
              ? isEn
                ? "Import audio (MP3, WAV, M4A, AAC, OGG · 15 MB max)"
                : "Importer un audio (MP3, WAV, M4A, AAC, OGG · 15 Mo max)"
              : isEn
                ? "Import a video, an image, or audio"
                : "Importer une vidéo, une image ou un audio"
          }
          className={cn(
            "flex w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed px-3 py-3 text-center transition-colors duration-200 ease-out",
            dragOver
              ? "border-white/40 bg-white/[0.08]"
              : "border-[var(--ed-line-strong)] bg-[var(--ed-bg)]/40 hover:border-white/30 hover:bg-white/[0.04]",
          )}
        >
          <span className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--ed-text)]">
            {importing > 0 ? (
              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            ) : (
              <Upload size={14} aria-hidden="true" />
            )}
            {importing > 0
              ? isEn
                ? "Importing…"
                : "Import en cours…"
              : audioMode
                ? isEn
                  ? "Import audio"
                  : "Importer un audio"
                : isEn
                  ? "Import media"
                  : "Importer un média"}
          </span>
          <span className="text-xs leading-4 text-[var(--ed-muted)]">
            {audioMode
              ? isEn
                ? "Drop or click · MP3, WAV, M4A, AAC, OGG · 15 MB max"
                : "Glisse-dépose ou clique · MP3, WAV, M4A, AAC, OGG · 15 Mo max"
              : isEn
                ? "Drop or click · video, image, audio"
                : "Glisse-dépose ou clique · vidéo, image, audio"}
          </span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept={MEDIA_ACCEPT}
          multiple
          className="hidden"
          onChange={(event) => {
            if (event.target.files?.length) void importFiles(event.target.files, false);
            event.target.value = "";
          }}
        />
        <input
          ref={audioFileRef}
          type="file"
          accept={AUDIO_ACCEPT}
          multiple
          className="hidden"
          onChange={(event) => {
            if (event.target.files?.length) void importFiles(event.target.files, true);
            event.target.value = "";
          }}
        />
        <input
          ref={srtRef}
          type="file"
          accept=".srt,text/plain"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void importSrt(file);
            event.target.value = "";
          }}
        />

        <div className="relative">
          <Search
            size={14}
            aria-hidden="true"
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--ed-faint)]"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={isEn ? "Search media" : "Rechercher un média"}
            aria-label={isEn ? "Search media" : "Rechercher un média"}
            maxLength={80}
            className="h-9 w-full rounded-lg border border-[var(--ed-line)] bg-[var(--ed-bg)] pl-8 pr-8 text-[13px] text-[var(--ed-text)] outline-none transition-colors duration-200 ease-out placeholder:text-[var(--ed-faint)] focus-visible:border-[var(--ed-line-strong)]"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label={isEn ? "Clear search" : "Effacer la recherche"}
              title={isEn ? "Clear search" : "Effacer la recherche"}
              className="absolute right-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-[var(--ed-muted)] transition-colors duration-200 ease-out hover:bg-white/[0.06] hover:text-[var(--ed-text)]"
            >
              <X size={13} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div
          role="group"
          aria-label={isEn ? "Filter media by type" : "Filtrer les médias par type"}
          className="grid grid-cols-5 gap-0.5 rounded-lg bg-[var(--ed-bg)] p-1"
        >
          {FILTERS.map((filter) => {
            const active = assetFilter === filter.id;
            return (
              <button
                key={filter.id}
                type="button"
                aria-pressed={active}
                onClick={() => setAssetFilter(filter.id)}
                title={
                  filter.id === "text"
                    ? isEn
                      ? "Subtitles and text"
                      : "Sous-titres et texte"
                    : isEn
                      ? `Show: ${filter.en}`
                      : `Afficher : ${filter.fr.toLowerCase()}`
                }
                className={cn(
                  "h-8 rounded-md px-0.5 text-[13px] leading-none transition-colors duration-200 ease-out",
                  active
                    ? "bg-white/[0.1] text-[var(--ed-text)]"
                    : "text-[var(--ed-muted)] hover:bg-white/[0.04] hover:text-[var(--ed-text)]",
                )}
              >
                {isEn ? filter.en : filter.fr}
              </button>
            );
          })}
        </div>

        {assetFilter === "text" ? (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={addSubtitle}
                title={isEn ? "Add a subtitle block at the playhead" : "Ajouter un bloc de texte à la tête de lecture"}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--ed-line-strong)] bg-white/[0.04] px-2 text-[13px] text-[var(--ed-text)] transition-colors duration-200 ease-out hover:bg-white/[0.08]"
              >
                <Plus size={14} aria-hidden="true" />
                {isEn ? "Text" : "Texte"}
              </button>
              <button
                type="button"
                onClick={() => srtRef.current?.click()}
                title={isEn ? "Import a .srt subtitle file (256 KB max)" : "Importer un fichier de sous-titres .srt (256 Ko max)"}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--ed-line)] px-2 text-[13px] text-[var(--ed-text)] transition-colors duration-200 ease-out hover:border-[var(--ed-line-strong)] hover:bg-white/[0.04]"
              >
                <Subtitles size={14} aria-hidden="true" />
                SRT
              </button>
            </div>
            <p className="text-xs leading-5 text-[var(--ed-muted)]">
              {isEn
                ? "Text blocks live on the Subtitles track. Click a block to edit its words in the inspector."
                : "Les blocs de texte vivent sur la piste Sous-titres. Clique un bloc pour modifier ses mots dans les réglages."}
            </p>
            {subtitleClips.length > 0 ? (
              <ul className="space-y-1.5">
                {subtitleClips.map((clip) => (
                  <li key={clip.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedClipId(clip.id);
                        setPlayhead(clip.start);
                        setAssetFilter("text");
                      }}
                      title={isEn ? "Select this subtitle block" : "Sélectionner ce bloc de sous-titres"}
                      className="flex w-full items-start gap-2 rounded-lg border border-[var(--ed-line)] bg-[var(--ed-bg)]/50 px-2.5 py-2 text-left transition-colors duration-200 ease-out hover:border-[var(--ed-line-strong)] hover:bg-white/[0.04]"
                    >
                      <span className="mt-0.5 shrink-0 text-xs tabular-nums text-[var(--ed-faint)]">
                        {formatTimecode(clip.start, doc.fps)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[13px] text-[var(--ed-text)]">
                        {clip.text || (isEn ? "Empty text" : "Texte vide")}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-lg border border-dashed border-[var(--ed-line)] px-3 py-3 text-center text-xs leading-5 text-[var(--ed-muted)]">
                {isEn ? "No text block yet. Add one or ask the AI assistant to create subtitles." : "Aucun bloc de texte. Ajoute-en un ou demande les sous-titres à l’assistant IA."}
              </p>
            )}
          </div>
        ) : (
          <ul className="space-y-1.5">
            {assets.map((asset) => {
              const selected = selectedAssetId === asset.id;
              const Icon = asset.kind === "video" ? Film : asset.kind === "image" ? ImageIcon : Music;
              return (
                <li key={asset.id}>
                  <div
                    className={cn(
                      "rounded-xl border p-1.5 transition-colors duration-200 ease-out",
                      selected
                        ? "border-[var(--ed-line-strong)] bg-white/[0.06]"
                        : "border-[var(--ed-line)] bg-[var(--ed-bg)]/40 hover:border-[var(--ed-line-strong)] hover:bg-white/[0.03]",
                    )}
                  >
                    <button
                      type="button"
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.setData("asset-id", asset.id);
                        event.dataTransfer.effectAllowed = "copy";
                      }}
                      onClick={() => setSelectedAssetId(selected ? null : asset.id)}
                      onDoubleClick={() => addToTimeline(asset)}
                      aria-pressed={selected}
                      title={
                        isEn
                          ? "Click to select · drag onto the timeline or double-click to add at the playhead"
                          : "Clique pour sélectionner · glisse sur la timeline ou double-clique pour ajouter à la tête de lecture"
                      }
                      className="flex w-full cursor-grab items-center gap-2.5 rounded-lg text-left active:cursor-grabbing"
                    >
                      <span className="relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-[var(--ed-raised)] text-[var(--ed-muted)]">
                        {asset.kind === "image" && asset.url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={asset.url} alt="" className="h-full w-full object-cover" draggable={false} />
                        ) : asset.kind === "video" && asset.url ? (
                          <video src={asset.url} muted playsInline preload="metadata" className="pointer-events-none h-full w-full object-cover" />
                        ) : (
                          <Icon size={18} aria-hidden="true" />
                        )}
                        <span className="absolute bottom-0.5 right-0.5 rounded bg-black/75 px-1 text-[11px] leading-4 tabular-nums text-white">
                          {shortDuration(asset.duration)}
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] leading-5 text-[var(--ed-text)]">{asset.name}</span>
                        <span className="flex items-center gap-1 text-xs leading-4 text-[var(--ed-muted)]">
                          <Icon size={11} aria-hidden="true" />
                          {asset.kind === "video"
                            ? isEn ? "Video" : "Vidéo"
                            : asset.kind === "image"
                              ? isEn ? "Image" : "Image"
                              : asset.role === "music"
                                ? isEn ? "Music" : "Musique"
                                : isEn ? "Audio" : "Audio"}
                          {asset.uploadId ? ` · ${isEn ? "saved" : "enregistré"}` : ""}
                        </span>
                      </span>
                    </button>
                  </div>
                </li>
              );
            })}
            {assets.length === 0 ? (
              <li className="rounded-xl border border-dashed border-[var(--ed-line)] px-3 py-4 text-center text-xs leading-5 text-[var(--ed-muted)]">
                {normalizedQuery
                  ? isEn
                    ? `No media matches “${query.trim()}”.`
                    : `Aucun média ne correspond à « ${query.trim()} ».`
                  : assetFilter === "all"
                    ? isEn
                      ? "No media yet. Import a clip, an image or an audio file to start."
                      : "Aucun média. Importe une vidéo, une image ou un audio pour commencer."
                    : isEn
                      ? "No media of this type yet."
                      : "Aucun média de ce type pour l’instant."}
              </li>
            ) : null}
          </ul>
        )}

        <div className="space-y-2 border-t border-[var(--ed-line)] pt-3">
          <p className="text-[13px] font-medium text-[var(--ed-text)]">{isEn ? "Project" : "Projet"}</p>
          {projects.length > 0 ? (
            <select
              value={projectValue}
              aria-label={isEn ? "Open a ready film" : "Ouvrir un film prêt"}
              title={isEn ? "Load an existing film into the editor" : "Charger un film existant dans l’éditeur"}
              onChange={(event) => {
                const project = projects.find((item) => item.id === event.target.value);
                if (project) void openProject(project);
              }}
              className="h-9 w-full rounded-lg border border-[var(--ed-line)] bg-[var(--ed-bg)] px-2 text-[13px] text-[var(--ed-text)] outline-none transition-colors duration-200 ease-out focus-visible:border-[var(--ed-line-strong)]"
            >
              <option value="">{isEn ? "Open a project…" : "Ouvrir un projet…"}</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.title}
                </option>
              ))}
            </select>
          ) : (
            <p className="text-xs leading-5 text-[var(--ed-muted)]">
              {isEn ? "No ready film yet. Import media or load the example." : "Aucun film prêt. Importe des médias ou charge l’exemple."}
            </p>
          )}
          <button
            type="button"
            onClick={() => void loadExample()}
            title={isEn ? "Load a small guided project: 3 cards, subtitles and ready-to-edit tracks" : "Charger un petit projet guidé : 3 cartes, des sous-titres et des pistes prêtes à monter"}
            className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--ed-line-strong)] px-2.5 text-[13px] text-[var(--ed-text)] transition-colors duration-200 ease-out hover:bg-white/[0.05]"
          >
            <Clapperboard size={14} aria-hidden="true" />
            {isEn ? "Load guided example" : "Charger l’exemple guidé"}
          </button>
          <p className="text-xs leading-5 text-[var(--ed-faint)]">
            {isEn
              ? "A 12-second example: 3 title cards, captions and a ready timeline."
              : "Un exemple de 12 s : 3 cartes, des sous-titres et une timeline prête."}
          </p>
        </div>
      </div>

      {selectedAsset && assetFilter !== "text" ? (
        <div className="shrink-0 space-y-1.5 border-t border-[var(--ed-line)] bg-[var(--ed-panel)] p-2.5">
          <p className="truncate text-xs text-[var(--ed-muted)]" title={selectedAsset.name}>
            {isEn ? "Selected:" : "Sélection :"} <span className="text-[var(--ed-text)]">{selectedAsset.name}</span>
          </p>
          {selectedAsset.kind === "audio" ? (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => addToTimeline(selectedAsset, "voice")}
                title={isEn ? "Add to the Voiceover track at the playhead" : "Ajouter sur la piste Voix off à la tête de lecture"}
                className="h-9 rounded-lg border border-[var(--ed-line-strong)] bg-white/[0.05] text-[13px] text-[var(--ed-text)] transition-colors duration-200 ease-out hover:bg-white/[0.09]"
              >
                {isEn ? "Voiceover" : "Voix off"}
              </button>
              <button
                type="button"
                onClick={() => addToTimeline(selectedAsset, "music")}
                title={isEn ? "Add to the Music track (looped) at the playhead" : "Ajouter sur la piste Musique (en boucle) à la tête de lecture"}
                className="h-9 rounded-lg border border-[var(--ed-line-strong)] bg-white/[0.05] text-[13px] text-[var(--ed-text)] transition-colors duration-200 ease-out hover:bg-white/[0.09]"
              >
                {isEn ? "Music" : "Musique"}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => addToTimeline(selectedAsset)}
              title={
                selectedAsset.kind === "image"
                  ? isEn
                    ? "Add to the Images track at the playhead"
                    : "Ajouter sur la piste Images à la tête de lecture"
                  : isEn
                    ? "Add to the Video track at the playhead"
                    : "Ajouter sur la piste Vidéo à la tête de lecture"
              }
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--ed-line-strong)] bg-white/[0.05] px-2.5 text-[13px] text-[var(--ed-text)] transition-colors duration-200 ease-out hover:bg-white/[0.09]"
            >
              <Plus size={14} aria-hidden="true" />
              {isEn ? "Add to timeline" : "Ajouter à la timeline"}
            </button>
          )}
        </div>
      ) : null}

      <span className="sr-only" aria-live="polite">
        {importing > 0 ? (isEn ? "Import in progress" : "Import en cours") : ""}
      </span>
    </aside>
  );
}
