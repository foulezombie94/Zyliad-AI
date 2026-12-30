"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Copy,
  Eye,
  EyeOff,
  Lock,
  Magnet,
  Plus,
  Scissors,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { EditorWaveformCanvas } from "@/components/editor/EditorWaveformCanvas";
import { MAX_TRACKS } from "@/lib/editor/defaults";
import {
  MAX_TIMELINE_SECONDS,
  clipDuration,
  findAsset,
  formatTimecode,
  snapTime,
} from "@/lib/editor/timeline";
import type { EditorDoc, TimelineClip, Track, TrackKind } from "@/lib/editor/types";
import { cn } from "@/lib/utils";
import type { EditorController } from "@/components/editor/editorController";

const HEADER_WIDTH = 200;
const ZOOM_MIN = 20;
const ZOOM_MAX = 160;

const KIND_META: Record<TrackKind, { badge: string; color: string; fr: string; en: string }> = {
  video: { badge: "V", color: "#7aa2f7", fr: "Vidéo", en: "Video" },
  image: { badge: "V", color: "#5ec8b8", fr: "Images", en: "Images" },
  voice: { badge: "A", color: "#67c0ac", fr: "Voix off", en: "Voiceover" },
  music: { badge: "A", color: "#6bc2b1", fr: "Musique", en: "Music" },
  subtitle: { badge: "T", color: "#e2b15c", fr: "Sous-titres", en: "Subtitles" },
};

const TRACK_KINDS: TrackKind[] = ["video", "image", "voice", "music", "subtitle"];

const DEFAULT_HEIGHTS: Record<TrackKind, number> = {
  video: 56,
  image: 48,
  voice: 48,
  music: 48,
  subtitle: 40,
};

const TOOL_BUTTON =
  "inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--ed-line)] px-2.5 text-[13px] leading-none text-[var(--ed-text)] transition-colors duration-200 ease-out hover:border-[var(--ed-line-strong)] hover:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-[var(--ed-line)] disabled:hover:bg-transparent";

function tint(hex: string, alpha: number) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function rulerStep(zoom: number) {
  const steps = [0.5, 1, 2, 5, 10, 15, 30, 60];
  return steps.find((step) => step * zoom >= 56) ?? 60;
}

function rulerLabel(seconds: number, step: number) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  if (step < 1) return `${minutes}:${rest.toFixed(1).padStart(4, "0")}`;
  return `${minutes}:${String(Math.round(rest)).padStart(2, "0")}`;
}

type GhostRect = {
  key: string;
  kind: "add" | "change" | "remove";
  start: number;
  duration: number;
};

function buildGhosts(currentClips: TimelineClip[], proposedClips: TimelineClip[] | null): GhostRect[] {
  if (!proposedClips) return [];
  const ghosts: GhostRect[] = [];
  const currentById = new Map(currentClips.map((clip) => [clip.id, clip]));
  const proposedIds = new Set(proposedClips.map((clip) => clip.id));
  for (const clip of proposedClips) {
    const current = currentById.get(clip.id);
    if (!current) {
      ghosts.push({ key: `add-${clip.id}`, kind: "add", start: clip.start, duration: clipDuration(clip) });
    } else if (JSON.stringify(current) !== JSON.stringify(clip)) {
      ghosts.push({ key: `change-${clip.id}`, kind: "change", start: clip.start, duration: clipDuration(clip) });
    }
  }
  for (const clip of currentClips) {
    if (!proposedIds.has(clip.id)) {
      ghosts.push({ key: `remove-${clip.id}`, kind: "remove", start: clip.start, duration: clipDuration(clip) });
    }
  }
  return ghosts;
}

function proposedTrackFor(doc: EditorDoc, proposed: EditorDoc | undefined, track: Track): Track | null {
  if (!proposed) return null;
  const byId = proposed.tracks.find((item) => item.id === track.id);
  if (byId) return byId;
  const byKind = proposed.tracks.find(
    (item) => item.kind === track.kind && !doc.tracks.some((current) => current.id === item.id),
  );
  return byKind ?? null;
}

export function EditorTimeline({ editor }: { editor: EditorController }) {
  const {
    isEn,
    doc,
    waveforms,
    selected,
    selectedClipId,
    setSelectedClipId,
    setSelectedAssetId,
    playhead,
    setPlayhead,
    setPlaying,
    zoom,
    setZoom,
    magnet,
    setMagnet,
    duration,
    trackHeights,
    setTrackHeight,
    updateTrack,
    addTrack,
    addAssetToTrack,
    splitSelected,
    duplicateSelected,
    deleteSelected,
    onClipPointerDown,
    onClipPointerMove,
    onClipPointerUp,
    aiProposal,
    timelineWidth,
    notify,
  } = editor;

  const [addOpen, setAddOpen] = useState(false);
  const rulerRef = useRef<HTMLDivElement>(null);
  const scrubRef = useRef(false);
  const resizeRef = useRef<{ trackId: string; startY: number; startHeight: number } | null>(null);

  useEffect(() => {
    if (!addOpen) return;
    function onDown(event: PointerEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-ed-popover]")) return;
      setAddOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setAddOpen(false);
    }
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [addOpen]);

  const step = useMemo(() => rulerStep(zoom), [zoom]);
  const tickPx = step * zoom;
  const tickCount = Math.min(800, Math.floor(timelineWidth / tickPx) + 1);
  const ticks = useMemo(() => Array.from({ length: tickCount }, (_, index) => index * step), [tickCount, step]);
  const timelineEmpty = doc.tracks.every((track) => track.clips.length === 0);
  const ghostDoc = aiProposal?.nextDoc ?? undefined;

  function seekFromClientX(clientX: number) {
    const ruler = rulerRef.current;
    if (!ruler) return;
    const rect = ruler.getBoundingClientRect();
    const next = Math.max(0, Math.min(MAX_TIMELINE_SECONDS, (clientX - rect.left) / zoom));
    setPlayhead(next);
    setPlaying(false);
  }

  function beginScrub(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    scrubRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    seekFromClientX(event.clientX);
  }

  function moveScrub(event: React.PointerEvent<HTMLDivElement>) {
    if (!scrubRef.current) return;
    seekFromClientX(event.clientX);
  }

  function endScrub(event: React.PointerEvent<HTMLDivElement>) {
    if (!scrubRef.current) return;
    scrubRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function beginResize(event: React.PointerEvent<HTMLSpanElement>, trackId: string, height: number) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    resizeRef.current = { trackId, startY: event.clientY, startHeight: height };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveResize(event: React.PointerEvent<HTMLSpanElement>) {
    const resize = resizeRef.current;
    if (!resize) return;
    setTrackHeight(resize.trackId, resize.startHeight + (event.clientY - resize.startY));
  }

  function endResize(event: React.PointerEvent<HTMLSpanElement>) {
    if (!resizeRef.current) return;
    resizeRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function handleTrackDrop(event: React.DragEvent<HTMLDivElement>, track: Track) {
    event.preventDefault();
    const assetId = event.dataTransfer.getData("asset-id");
    const asset = doc.assets.find((item) => item.id === assetId);
    if (!asset) return;
    const accepts =
      (track.kind === "video" && asset.kind === "video") ||
      (track.kind === "image" && asset.kind === "image") ||
      ((track.kind === "voice" || track.kind === "music") && asset.kind === "audio");
    if (!accepts) {
      notify(
        isEn
          ? "This media does not fit this track. Drop video on Video, images on Images, audio on Voiceover or Music."
          : "Ce média ne correspond pas à cette piste. Dépose une vidéo sur Vidéo, une image sur Images, un audio sur Voix off ou Musique.",
      );
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const raw = Math.max(0, (event.clientX - rect.left) / zoom);
    addAssetToTrack(asset, track.kind, snapTime(doc, raw, playhead, magnet), track.id);
  }

  return (
    <section
      aria-label={isEn ? "Timeline" : "Timeline"}
      className="shrink-0 border-t border-[var(--ed-line)] bg-[var(--ed-panel)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 px-2.5 py-1.5">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={splitSelected}
            disabled={!selected}
            title={isEn ? "Split the selected clip at the playhead (S)" : "Couper le plan sélectionné à la tête de lecture (S)"}
            className={TOOL_BUTTON}
          >
            <Scissors size={14} aria-hidden="true" />
            {isEn ? "Split" : "Couper"}
          </button>
          <button
            type="button"
            onClick={duplicateSelected}
            disabled={!selected}
            title={isEn ? "Duplicate the selected clip (Ctrl+D)" : "Dupliquer le plan sélectionné (Ctrl+D)"}
            className={TOOL_BUTTON}
          >
            <Copy size={14} aria-hidden="true" />
            {isEn ? "Duplicate" : "Dupliquer"}
          </button>
          <button
            type="button"
            onClick={deleteSelected}
            disabled={!selected}
            title={isEn ? "Delete the selected clip (Delete)" : "Supprimer le plan sélectionné (Suppr)"}
            className={TOOL_BUTTON}
          >
            <Trash2 size={14} aria-hidden="true" />
            {isEn ? "Delete" : "Supprimer"}
          </button>

          <span className="mx-0.5 hidden h-5 w-px bg-[var(--ed-line)] sm:inline-block" aria-hidden="true" />

          <button
            type="button"
            onClick={() => setMagnet((current) => !current)}
            aria-pressed={magnet}
            title={
              isEn
                ? "Snapping: align clips with clip edges and the playhead"
                : "Aimant : aligner les plans sur les bords des plans et la tête de lecture"
            }
            className={cn(
              TOOL_BUTTON,
              magnet && "border-[var(--ed-line-strong)] bg-white/[0.08] hover:bg-white/[0.1]",
            )}
          >
            <Magnet size={14} aria-hidden="true" />
            {isEn ? "Snap" : "Aimant"}
          </button>

          <div className="relative" data-ed-popover>
            <button
              type="button"
              onClick={() => setAddOpen((current) => !current)}
              aria-expanded={addOpen}
              aria-haspopup="menu"
              title={isEn ? `Add a track (${MAX_TRACKS} max)` : `Ajouter une piste (${MAX_TRACKS} max)`}
              className={cn(TOOL_BUTTON, addOpen && "border-[var(--ed-line-strong)] bg-white/[0.08]")}
            >
              <Plus size={14} aria-hidden="true" />
              {isEn ? "Add track" : "Ajouter une piste"}
            </button>
            {addOpen ? (
              <div
                role="menu"
                aria-label={isEn ? "Track type" : "Type de piste"}
                className="absolute bottom-full left-0 z-50 mb-1.5 w-52 rounded-xl border border-[var(--ed-line-strong)] bg-[#18202c] p-1.5 shadow-2xl shadow-black/50"
              >
                {TRACK_KINDS.map((kind) => {
                  const meta = KIND_META[kind];
                  const atLimit = doc.tracks.length >= MAX_TRACKS;
                  return (
                    <button
                      key={kind}
                      type="button"
                      role="menuitem"
                      disabled={atLimit}
                      onClick={() => {
                        addTrack(kind);
                        setAddOpen(false);
                      }}
                      title={
                        atLimit
                          ? isEn
                            ? `Maximum of ${MAX_TRACKS} tracks reached`
                            : `Limite de ${MAX_TRACKS} pistes atteinte`
                          : isEn
                            ? `Add a ${meta.en} track`
                            : `Ajouter une piste ${meta.fr}`
                      }
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-[var(--ed-text)] transition-colors duration-200 ease-out hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                    >
                      <span
                        aria-hidden="true"
                        className="grid size-5 shrink-0 place-items-center rounded text-[11px] font-bold"
                        style={{ backgroundColor: tint(meta.color, 0.22), color: meta.color }}
                      >
                        {meta.badge}
                      </span>
                      {isEn ? meta.en : meta.fr}
                    </button>
                  );
                })}
                {doc.tracks.length >= MAX_TRACKS ? (
                  <p className="px-2.5 pb-1 pt-1.5 text-xs text-[var(--ed-muted)]">
                    {isEn ? "Maximum reached: remove clips to free a track." : "Limite atteinte : libère une piste en retirant ses plans."}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          {aiProposal?.nextDoc ? (
            <span
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-dashed border-white/25 px-2.5 text-xs text-[var(--ed-muted)]"
              title={
                isEn
                  ? "Dashed blocks show the AI proposal. Nothing is applied until you click Apply."
                  : "Les blocs en pointillés montrent la proposition IA. Rien n’est appliqué avant « Appliquer »."
              }
            >
              <span className="size-1.5 rounded-full bg-[var(--ed-accent)]" aria-hidden="true" />
              {isEn ? "AI preview · not applied" : "Aperçu IA · non appliqué"}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          <span
            className="hidden text-xs tabular-nums text-[var(--ed-muted)] sm:inline"
            title={isEn ? "Total timeline duration" : "Durée totale de la timeline"}
          >
            {formatTimecode(duration, doc.fps)}
          </span>
          <button
            type="button"
            onClick={() => setZoom(Math.max(ZOOM_MIN, zoom - 12))}
            disabled={zoom <= ZOOM_MIN}
            aria-label={isEn ? "Zoom out timeline" : "Dézoomer la timeline"}
            title={isEn ? "Zoom out timeline" : "Dézoomer la timeline"}
            className="grid size-8 place-items-center rounded-lg text-[var(--ed-muted)] transition-colors duration-200 ease-out hover:bg-white/[0.06] hover:text-[var(--ed-text)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ZoomOut size={15} aria-hidden="true" />
          </button>
          <input
            type="range"
            min={ZOOM_MIN}
            max={ZOOM_MAX}
            step={4}
            value={zoom}
            onChange={(event) => setZoom(Number(event.target.value))}
            aria-label={isEn ? "Timeline zoom" : "Zoom de la timeline"}
            title={isEn ? "Timeline zoom" : "Zoom de la timeline"}
            className="h-8 w-20 cursor-pointer sm:w-28"
          />
          <button
            type="button"
            onClick={() => setZoom(Math.min(ZOOM_MAX, zoom + 12))}
            disabled={zoom >= ZOOM_MAX}
            aria-label={isEn ? "Zoom in timeline" : "Zoomer la timeline"}
            title={isEn ? "Zoom in timeline" : "Zoomer la timeline"}
            className="grid size-8 place-items-center rounded-lg text-[var(--ed-muted)] transition-colors duration-200 ease-out hover:bg-white/[0.06] hover:text-[var(--ed-text)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ZoomIn size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="zy-ed-scroll max-h-[min(42vh,340px)] overflow-auto overscroll-contain" data-timeline-scroll>
        <div className="relative" style={{ width: HEADER_WIDTH + timelineWidth }}>
          {/* Time ruler */}
          <div className="sticky top-0 z-20 flex h-7 border-b border-[var(--ed-line)] bg-[var(--ed-panel)]">
            <div className="sticky left-0 z-40 flex w-[200px] shrink-0 items-center border-r border-[var(--ed-line)] bg-[var(--ed-panel)] px-3 text-xs font-medium text-[var(--ed-muted)]">
              {isEn ? "Tracks" : "Pistes"}
            </div>
            <div
              ref={rulerRef}
              role="slider"
              tabIndex={0}
              aria-label={isEn ? "Playhead position" : "Position de la tête de lecture"}
              aria-valuemin={0}
              aria-valuemax={Math.round(duration * 10) / 10}
              aria-valuenow={Math.round(Math.min(playhead, duration) * 10) / 10}
              aria-valuetext={formatTimecode(playhead, doc.fps)}
              title={isEn ? "Click or drag to move the playhead" : "Cliquer ou glisser pour déplacer la tête de lecture"}
              onPointerDown={beginScrub}
              onPointerMove={moveScrub}
              onPointerUp={endScrub}
              onPointerCancel={endScrub}
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft") {
                  event.preventDefault();
                  setPlayhead(Math.max(0, playhead - (event.shiftKey ? 1 : 0.1)));
                }
                if (event.key === "ArrowRight") {
                  event.preventDefault();
                  setPlayhead(Math.min(MAX_TIMELINE_SECONDS, playhead + (event.shiftKey ? 1 : 0.1)));
                }
              }}
              className="relative h-full shrink-0 cursor-col-resize touch-none select-none"
              style={{ width: timelineWidth }}
            >
              {ticks.map((time) => (
                <span
                  key={time}
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-0 top-0 flex flex-col justify-between"
                  style={{ left: time * zoom }}
                >
                  <span className="pl-1.5 pt-1 text-[11px] leading-none tabular-nums text-[var(--ed-muted)]">
                    {rulerLabel(time, step)}
                  </span>
                  <span className="h-2 w-px bg-white/20" />
                </span>
              ))}
            </div>
          </div>

          {/* Tracks */}
          {doc.tracks.map((track, trackIndex) => {
            const meta = KIND_META[track.kind];
            const height = trackHeights[track.id] ?? DEFAULT_HEIGHTS[track.kind];
            const kindLabel = isEn ? meta.en : meta.fr;
            const proposedTrack = proposedTrackFor(doc, ghostDoc, track);
            const ghosts = buildGhosts(track.clips, proposedTrack ? proposedTrack.clips : null);
            const showMute = track.kind !== "subtitle" && track.kind !== "image";
            const showHide = track.kind !== "voice" && track.kind !== "music";
            return (
              <div key={track.id} className="flex border-b border-[var(--ed-line)] last:border-b-0">
                <div
                  className="sticky left-0 z-30 flex w-[200px] shrink-0 items-center gap-1.5 border-r border-[var(--ed-line)] bg-[var(--ed-panel)] pl-2.5 pr-1"
                  style={{ height }}
                >
                  <span
                    aria-hidden="true"
                    title={kindLabel}
                    className="grid size-5 shrink-0 place-items-center rounded text-[11px] font-bold"
                    style={{ backgroundColor: tint(meta.color, 0.22), color: meta.color }}
                  >
                    {meta.badge}
                  </span>
                  <input
                    key={`${track.id}:${track.name}`}
                    defaultValue={track.name}
                    aria-label={isEn ? `Rename track: ${track.name}` : `Renommer la piste : ${track.name}`}
                    title={isEn ? "Rename this track (Enter to save)" : "Renommer cette piste (Entrée pour valider)"}
                    maxLength={32}
                    onBlur={(event) => {
                      const value = event.target.value.trim();
                      if (value && value !== track.name) {
                        updateTrack(track.id, { name: value }, isEn ? "Rename track" : "Renommer la piste");
                      } else {
                        event.target.value = track.name;
                      }
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") event.currentTarget.blur();
                      if (event.key === "Escape") {
                        event.currentTarget.value = track.name;
                        event.currentTarget.blur();
                      }
                    }}
                    className="h-8 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 text-[13px] text-[var(--ed-text)] outline-none transition-colors duration-200 ease-out hover:border-[var(--ed-line)] focus-visible:border-[var(--ed-line-strong)]"
                  />
                  <div className="flex shrink-0 items-center">
                    {showMute ? (
                      <button
                        type="button"
                        onClick={() =>
                          updateTrack(
                            track.id,
                            { muted: !track.muted },
                            track.muted ? (isEn ? "Unmute track" : "Rétablir le son de la piste") : isEn ? "Mute track" : "Couper le son de la piste",
                          )
                        }
                        aria-pressed={track.muted}
                        aria-label={track.muted ? (isEn ? `Unmute ${track.name}` : `Rétablir le son de ${track.name}`) : isEn ? `Mute ${track.name}` : `Couper le son de ${track.name}`}
                        title={track.muted ? (isEn ? "Track muted · click to unmute" : "Piste coupée · cliquer pour rétablir") : isEn ? "Mute track" : "Couper le son de la piste"}
                        className={cn(
                          "grid size-7 place-items-center rounded-md transition-colors duration-200 ease-out hover:bg-white/[0.06] hover:text-[var(--ed-text)]",
                          track.muted ? "text-[var(--ed-accent)]" : "text-[var(--ed-muted)]",
                        )}
                      >
                        {track.muted ? <VolumeX size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
                      </button>
                    ) : null}
                    {showHide ? (
                      <button
                        type="button"
                        onClick={() =>
                          updateTrack(
                            track.id,
                            { hidden: !track.hidden },
                            track.hidden ? (isEn ? "Show track" : "Afficher la piste") : isEn ? "Hide track" : "Masquer la piste",
                          )
                        }
                        aria-pressed={track.hidden}
                        aria-label={track.hidden ? (isEn ? `Show ${track.name}` : `Afficher ${track.name}`) : isEn ? `Hide ${track.name}` : `Masquer ${track.name}`}
                        title={track.hidden ? (isEn ? "Track hidden · click to show" : "Piste masquée · cliquer pour afficher") : isEn ? "Hide track in preview and export" : "Masquer la piste dans l’aperçu et l’export"}
                        className={cn(
                          "grid size-7 place-items-center rounded-md transition-colors duration-200 ease-out hover:bg-white/[0.06] hover:text-[var(--ed-text)]",
                          track.hidden ? "text-[var(--ed-accent)]" : "text-[var(--ed-muted)]",
                        )}
                      >
                        {track.hidden ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() =>
                        updateTrack(
                          track.id,
                          { locked: !track.locked },
                          track.locked ? (isEn ? "Unlock track" : "Déverrouiller la piste") : isEn ? "Lock track" : "Verrouiller la piste",
                        )
                      }
                      aria-pressed={track.locked}
                      aria-label={track.locked ? (isEn ? `Unlock ${track.name}` : `Déverrouiller ${track.name}`) : isEn ? `Lock ${track.name}` : `Verrouiller ${track.name}`}
                      title={track.locked ? (isEn ? "Track locked · click to unlock" : "Piste verrouillée · cliquer pour déverrouiller") : isEn ? "Lock track (no move, trim, split or delete)" : "Verrouiller la piste (ni déplacement, ni coupe, ni suppression)"}
                      className={cn(
                        "grid size-7 place-items-center rounded-md transition-colors duration-200 ease-out hover:bg-white/[0.06] hover:text-[var(--ed-text)]",
                        track.locked ? "text-[var(--ed-text)]" : "text-[var(--ed-muted)]",
                      )}
                    >
                      {track.locked ? <Lock size={13} aria-hidden="true" /> : <Unlock size={13} aria-hidden="true" />}
                    </button>
                  </div>
                  <span
                    role="separator"
                    aria-orientation="horizontal"
                    aria-label={isEn ? `Resize ${track.name} track` : `Ajuster la hauteur de la piste ${track.name}`}
                    title={isEn ? "Drag to adjust track height" : "Glisser pour ajuster la hauteur de la piste"}
                    onPointerDown={(event) => beginResize(event, track.id, height)}
                    onPointerMove={moveResize}
                    onPointerUp={endResize}
                    onPointerCancel={endResize}
                    className="absolute inset-x-0 -bottom-1 z-40 h-2 cursor-row-resize touch-none"
                  />
                </div>

                <div
                  data-lane
                  onPointerDown={(event) => {
                    if (event.button !== 0) return;
                    setSelectedClipId(null);
                    beginScrub(event);
                  }}
                  onPointerMove={moveScrub}
                  onPointerUp={endScrub}
                  onPointerCancel={endScrub}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => handleTrackDrop(event, track)}
                  className={cn("relative shrink-0 touch-none", track.hidden && "opacity-40")}
                  style={{
                    width: timelineWidth,
                    height,
                    backgroundColor: "var(--ed-bg)",
                    backgroundImage: `repeating-linear-gradient(to right, rgba(255,255,255,0.045) 0px, rgba(255,255,255,0.045) 1px, transparent 1px, transparent ${tickPx}px)`,
                  }}
                >
                  {timelineEmpty && trackIndex === 0 && track.clips.length === 0 ? (
                    <span className="pointer-events-none absolute inset-0 grid place-items-center text-xs text-[var(--ed-faint)]">
                      {isEn ? "Drop a media here or load the guided example" : "Dépose un média ici ou charge l’exemple guidé"}
                    </span>
                  ) : null}

                  {track.clips.map((clip) => {
                    const asset = findAsset(doc, clip.assetId);
                    const selectedClip = selectedClipId === clip.id;
                    const width = Math.max(24, clipDuration(clip) * zoom - 2);
                    const label =
                      track.kind === "subtitle"
                        ? clip.text.trim() || (isEn ? "Empty text" : "Texte vide")
                        : asset?.name ?? (isEn ? "Clip" : "Plan");
                    const peaks = asset && asset.kind === "audio" ? waveforms[asset.id] : undefined;
                    return (
                      <div
                        key={clip.id}
                        role="button"
                        tabIndex={0}
                        aria-pressed={selectedClip}
                        aria-label={
                          isEn
                            ? `Clip ${label} on track ${track.name}, from ${formatTimecode(clip.start, doc.fps)} to ${formatTimecode(clip.start + clipDuration(clip), doc.fps)}. Drag to move, edges to trim.`
                            : `Plan ${label} sur la piste ${track.name}, de ${formatTimecode(clip.start, doc.fps)} à ${formatTimecode(clip.start + clipDuration(clip), doc.fps)}. Glisser pour déplacer, bords pour rogner.`
                        }
                        title={`${label} · ${clipDuration(clip).toFixed(2)} s`}
                        onPointerDown={(event) => onClipPointerDown(event, clip, "move")}
                        onPointerMove={onClipPointerMove}
                        onPointerUp={onClipPointerUp}
                        onPointerCancel={onClipPointerUp}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            event.stopPropagation();
                            setSelectedClipId(clip.id);
                            setSelectedAssetId(null);
                          }
                        }}
                        className={cn(
                          "group absolute inset-y-1.5 z-10 flex cursor-grab touch-none select-none items-stretch overflow-hidden rounded-md border border-white/10 border-l-[3px] pr-1 transition-shadow duration-150 ease-out focus-visible:z-20 active:cursor-grabbing",
                          selectedClip && "z-20 shadow-[0_0_0_2px_rgba(232,237,244,0.92)]",
                          track.locked && "cursor-not-allowed opacity-70",
                        )}
                        style={{
                          left: clip.start * zoom,
                          width,
                          backgroundColor: tint(meta.color, 0.22),
                          borderLeftColor: meta.color,
                        }}
                      >
                        {track.kind === "image" && asset?.url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={asset.url}
                            alt=""
                            draggable={false}
                            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
                          />
                        ) : null}
                        {peaks ? <EditorWaveformCanvas peaks={peaks} color={tint(meta.color, 0.85)} /> : null}
                        <span className="pointer-events-none relative z-10 block min-w-0 flex-1 truncate px-2 pt-1.5 text-xs font-medium leading-4 text-[var(--ed-text)]">
                          {track.kind === "subtitle" && !clip.text.trim() ? (
                            <span className="italic text-[var(--ed-muted)]">{isEn ? "Empty text" : "Texte vide"}</span>
                          ) : (
                            label
                          )}
                        </span>
                        {peaks ? (
                          <span className="pointer-events-none absolute right-1.5 top-1.5 z-10 rounded bg-black/35 px-1 text-[11px] leading-4 tabular-nums text-white/85">
                            {clipDuration(clip).toFixed(1)} s
                          </span>
                        ) : null}
                        <span
                          title={isEn ? "Drag to trim the start" : "Glisser pour rogner le début"}
                          onPointerDown={(event) => onClipPointerDown(event, clip, "in")}
                          className="absolute inset-y-0 left-0 z-20 w-2 cursor-ew-resize bg-white/0 transition-colors duration-150 ease-out group-hover:bg-white/30 hover:bg-white/55"
                        />
                        <span
                          title={isEn ? "Drag to trim the end" : "Glisser pour rogner la fin"}
                          onPointerDown={(event) => onClipPointerDown(event, clip, "out")}
                          className="absolute inset-y-0 right-0 z-20 w-2 cursor-ew-resize bg-white/0 transition-colors duration-150 ease-out group-hover:bg-white/30 hover:bg-white/55"
                        />
                      </div>
                    );
                  })}

                  {/* Ghost overlay: AI proposal preview, never interactive */}
                  {ghosts.map((ghost) => (
                    <div
                      key={ghost.key}
                      aria-hidden="true"
                      className={cn(
                        "pointer-events-none absolute inset-y-1.5 z-20 flex items-center justify-center overflow-hidden rounded-md border border-dashed",
                        ghost.kind === "remove"
                          ? "border-white/30 text-[var(--ed-muted)]"
                          : "border-white/75 bg-white/[0.08] text-white",
                      )}
                      style={{
                        left: ghost.start * zoom,
                        width: Math.max(18, ghost.duration * zoom - 2),
                        backgroundImage:
                          ghost.kind === "remove"
                            ? "repeating-linear-gradient(135deg, rgba(255,255,255,0.16) 0px, rgba(255,255,255,0.16) 4px, transparent 4px, transparent 8px)"
                            : undefined,
                      }}
                    >
                      <span className="truncate px-1 text-[11px] font-semibold uppercase tracking-[0.06em]">
                        {ghost.kind === "remove" ? (isEn ? "AI · removed" : "IA · retiré") : "IA"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          {/* Playhead */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 top-0 z-[25]"
            style={{ left: HEADER_WIDTH + playhead * zoom }}
          >
            <span className="absolute -left-[5.5px] top-0 h-4 w-[11px] rounded-b-[4px] bg-[var(--ed-playhead)] shadow-md shadow-black/40" />
            <span className="absolute bottom-0 left-0 top-0 w-px -translate-x-1/2 bg-[var(--ed-playhead)]" />
          </div>
        </div>
      </div>
    </section>
  );
}
