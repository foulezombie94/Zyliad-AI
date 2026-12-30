"use client";

import { Pause, Play, SkipBack, Volume2, VolumeX } from "lucide-react";
import { sanitizeSubtitleStyle } from "@/lib/editor/document";
import { ratioClass } from "@/lib/editor/preview";
import { findAsset, formatTimecode } from "@/lib/editor/timeline";
import type { Fps, Ratio, Resolution } from "@/lib/editor/types";
import { cn } from "@/lib/utils";
import type { EditorController } from "@/components/editor/editorController";

const DISPLAY_SCALES: Array<{ id: "fit" | "compact" | "large"; fr: string; en: string; hintFr: string; hintEn: string }> = [
  { id: "compact", fr: "75 %", en: "75%", hintFr: "Affichage réduit (75 %)", hintEn: "Smaller display (75%)" },
  { id: "fit", fr: "Ajuster", en: "Fit", hintFr: "Ajuster le moniteur à l’espace disponible", hintEn: "Fit the monitor to the available space" },
  { id: "large", fr: "125 %", en: "125%", hintFr: "Affichage agrandi (125 %), recadré par le moniteur", hintEn: "Larger display (125%), cropped by the monitor" },
];

const RATIOS: Ratio[] = ["9:16", "16:9", "1:1", "4:5"];
const RESOLUTIONS: Resolution[] = ["720p", "1080p"];
const FPS_VALUES: Fps[] = [24, 30];

const selectClass =
  "h-8 rounded-lg border border-[var(--ed-line)] bg-[var(--ed-panel)] px-2 text-[13px] text-[var(--ed-text)] outline-none transition-colors duration-200 ease-out hover:border-[var(--ed-line-strong)] focus-visible:border-[var(--ed-line-strong)]";

export function EditorPreview({ editor }: { editor: EditorController }) {
  const {
    isEn,
    doc,
    previewDoc,
    mobilePane,
    playhead,
    setPlayhead,
    playing,
    setPlaying,
    volume,
    setVolume,
    mutedPreview,
    setMutedPreview,
    duration,
    visual,
    subtitle,
    videoRef,
    audioRefs,
    previewStyle,
    previewScale,
    setPreviewScale,
    updateDocMeta,
    aiProposal,
  } = editor;

  const subtitleStyle = subtitle ? sanitizeSubtitleStyle(subtitle.style) : null;
  const subtitlesVisible = previewDoc.tracks.some((track) => track.kind === "subtitle" && !track.hidden);
  const widthBased = doc.ratio === "16:9";
  const frameSizeClass = widthBased
    ? previewScale === "compact"
      ? "w-[72%]"
      : previewScale === "large"
        ? "w-[125%] max-w-none"
        : "w-full max-w-[860px]"
    : previewScale === "compact"
      ? "h-[72%]"
      : previewScale === "large"
        ? "h-[125%] max-h-none"
        : "h-full";
  const subtitleFontSize = Math.round(
    Math.min(36, Math.max(13, subtitleStyle ? subtitleStyle.size * (previewScale === "compact" ? 0.8 : 1) : 22)),
  );
  const showAiPreview = Boolean(aiProposal?.nextDoc);

  return (
    <section
      aria-label={isEn ? "Preview monitor" : "Moniteur d’aperçu"}
      className={cn(
        "min-h-0 min-w-0 flex-col overflow-hidden bg-[var(--ed-bg)]",
        mobilePane === "preview" ? "flex" : "hidden lg:flex",
      )}
    >
      <div className="flex h-11 shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-[var(--ed-line)] px-3 py-1">
        <div
          role="group"
          aria-label={isEn ? "Monitor display zoom" : "Zoom d’affichage du moniteur"}
          className="flex h-8 items-center rounded-lg border border-[var(--ed-line)] bg-[var(--ed-panel)] p-0.5"
        >
          {DISPLAY_SCALES.map((scale) => {
            const active = previewScale === scale.id;
            return (
              <button
                key={scale.id}
                type="button"
                aria-pressed={active}
                onClick={() => setPreviewScale(scale.id)}
                title={isEn ? scale.hintEn : scale.hintFr}
                className={cn(
                  "h-7 rounded-md px-2 text-xs transition-colors duration-200 ease-out",
                  active
                    ? "bg-white/[0.1] text-[var(--ed-text)]"
                    : "text-[var(--ed-muted)] hover:text-[var(--ed-text)]",
                )}
              >
                {isEn ? scale.en : scale.fr}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={doc.ratio}
            aria-label={isEn ? "Project format (aspect ratio)" : "Format du projet (ratio)"}
            title={isEn ? "Project aspect ratio" : "Ratio du projet"}
            onChange={(event) =>
              updateDocMeta(
                { ratio: event.target.value as Ratio },
                isEn ? "Change format (ratio)" : "Modifier le format (ratio)",
              )
            }
            className={selectClass}
          >
            {RATIOS.map((ratio) => (
              <option key={ratio} value={ratio}>
                {ratio}
              </option>
            ))}
          </select>
          <select
            value={doc.resolution}
            aria-label={isEn ? "Export resolution" : "Résolution d’export"}
            title={isEn ? "Export resolution" : "Résolution d’export"}
            onChange={(event) =>
              updateDocMeta(
                { resolution: event.target.value as Resolution },
                isEn ? "Change resolution" : "Modifier la résolution",
              )
            }
            className={selectClass}
          >
            {RESOLUTIONS.map((resolution) => (
              <option key={resolution} value={resolution}>
                {resolution}
              </option>
            ))}
          </select>
          <select
            value={doc.fps}
            aria-label={isEn ? "Frame rate" : "Images par seconde"}
            title={isEn ? "Frame rate" : "Images par seconde"}
            onChange={(event) =>
              updateDocMeta(
                { fps: Number(event.target.value) as Fps },
                isEn ? "Change frame rate" : "Modifier la cadence",
              )
            }
            className={selectClass}
          >
            {FPS_VALUES.map((fps) => (
              <option key={fps} value={fps}>
                {fps} {isEn ? "fps" : "i/s"}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.045),transparent_72%)] p-4 sm:p-5">
        <div
          className={cn(
            "relative overflow-hidden rounded-xl bg-black shadow-2xl shadow-black/50 ring-1 ring-white/10",
            ratioClass(doc.ratio),
            frameSizeClass,
          )}
        >
          {visual?.track.kind === "video" ? (
            <video
              key="preview-video"
              ref={videoRef}
              className="h-full w-full object-contain"
              playsInline
              preload="metadata"
              style={previewStyle}
            />
          ) : visual?.track.kind === "image" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key="preview-image"
              src={findAsset(previewDoc, visual.clip.assetId)?.url}
              alt=""
              className="h-full w-full object-contain"
              style={previewStyle}
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center">
              <span className="grid size-10 place-items-center rounded-full bg-white/[0.06] text-white/50" aria-hidden="true">
                <Play size={16} />
              </span>
              <p className="text-[13px] leading-5 text-white/60">
                {isEn ? "Add media to preview your edit" : "Ajoute un média pour prévisualiser le montage"}
              </p>
            </div>
          )}

          {subtitle && subtitleStyle && subtitlesVisible ? (
            <p
              className={cn(
                "pointer-events-none absolute whitespace-pre-wrap text-center font-medium leading-snug",
                subtitleStyle.position === "bottom" && "inset-x-3 bottom-3",
                subtitleStyle.position === "top" && "left-1/2 top-3 w-max max-w-[88%] -translate-x-1/2",
                subtitleStyle.position === "center" && "left-1/2 top-1/2 w-max max-w-[88%] -translate-x-1/2 -translate-y-1/2",
              )}
              style={{
                fontFamily: subtitleStyle.font,
                fontSize: subtitleFontSize,
                color: subtitleStyle.color,
                textShadow: `0 0 2px ${subtitleStyle.outline}, 0 1px 3px ${subtitleStyle.outline}`,
                background: subtitleStyle.background || undefined,
                padding: subtitleStyle.background ? "0.1em 0.35em" : undefined,
                borderRadius: subtitleStyle.background ? 6 : undefined,
              }}
            >
              {subtitle.text}
            </p>
          ) : null}

          {showAiPreview ? (
            <span
              className="absolute left-2 top-2 inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-black/70 px-2 py-1 text-xs text-white backdrop-blur-sm"
              title={
                isEn
                  ? "AI proposal preview: nothing is applied until you click Apply"
                  : "Aperçu de la proposition IA : rien n’est appliqué avant « Appliquer »"
              }
            >
              <span className="size-1.5 rounded-full bg-[var(--ed-accent)]" aria-hidden="true" />
              {isEn ? "AI preview · not applied" : "Aperçu IA · non appliqué"}
            </span>
          ) : null}
        </div>

        {doc.tracks.flatMap((track) => track.clips).map((clip) => (
          <audio
            key={clip.id}
            ref={(node) => {
              audioRefs.current[clip.id] = node;
            }}
            className="hidden"
          />
        ))}
      </div>

      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-t border-[var(--ed-line)] bg-[var(--ed-panel)] px-3">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPlayhead(0);
              setPlaying(false);
            }}
            aria-label={isEn ? "Back to start" : "Revenir au début"}
            title={isEn ? "Back to start" : "Revenir au début"}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-[var(--ed-muted)] transition-colors duration-200 ease-out hover:bg-white/[0.06] hover:text-[var(--ed-text)]"
          >
            <SkipBack size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setPlaying((current) => !current)}
            aria-label={playing ? (isEn ? "Pause (Space)" : "Mettre en pause (Espace)") : isEn ? "Play (Space)" : "Lire (Espace)"}
            title={playing ? (isEn ? "Pause (Space)" : "Pause (Espace)") : isEn ? "Play (Space)" : "Lire (Espace)"}
            className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--ed-accent)] text-[var(--ed-accent-ink)] transition-colors duration-200 ease-out hover:bg-[var(--ed-accent-strong)]"
          >
            {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" className="translate-x-px" />}
          </button>
          <span
            className="ml-1 whitespace-nowrap font-mono text-[13px] tabular-nums text-[var(--ed-text)]"
            title={isEn ? "Playhead / total duration (mm:ss:frames)" : "Tête de lecture / durée totale (mm:ss:images)"}
          >
            {formatTimecode(playhead, doc.fps)}
            <span className="text-[var(--ed-muted)]"> / {formatTimecode(duration, doc.fps)}</span>
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMutedPreview((current) => !current)}
            aria-pressed={mutedPreview}
            aria-label={mutedPreview ? (isEn ? "Unmute preview" : "Rétablir le son de l’aperçu") : isEn ? "Mute preview" : "Couper le son de l’aperçu"}
            title={mutedPreview ? (isEn ? "Unmute preview" : "Rétablir le son de l’aperçu") : isEn ? "Mute preview" : "Couper le son de l’aperçu"}
            className={cn(
              "grid size-8 place-items-center rounded-lg transition-colors duration-200 ease-out hover:bg-white/[0.06]",
              mutedPreview ? "text-[var(--ed-text)]" : "text-[var(--ed-muted)] hover:text-[var(--ed-text)]",
            )}
          >
            {mutedPreview ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(event) => setVolume(Number(event.target.value))}
            aria-label={isEn ? "Preview volume" : "Volume de l’aperçu"}
            title={isEn ? "Preview volume" : "Volume de l’aperçu"}
            className="h-8 w-20 cursor-pointer sm:w-24"
          />
        </div>
      </div>
    </section>
  );
}
