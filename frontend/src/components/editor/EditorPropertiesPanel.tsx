"use client";

import { useState } from "react";
import { Copy, Scissors, Trash2 } from "lucide-react";
import { clampClipStart, clipDuration, formatTimecode } from "@/lib/editor/timeline";
import type { TimelineClip, TrackKind, TransitionKind } from "@/lib/editor/types";
import { cn } from "@/lib/utils";
import type { EditorController } from "@/components/editor/editorController";

const INPUT =
  "h-9 w-full rounded-lg border border-[var(--ed-line)] bg-[var(--ed-bg)] px-2.5 text-[13px] text-[var(--ed-text)] outline-none transition-colors duration-200 ease-out placeholder:text-[var(--ed-faint)] focus-visible:border-[var(--ed-line-strong)]";
const TEXTAREA =
  "w-full resize-y rounded-lg border border-[var(--ed-line)] bg-[var(--ed-bg)] px-2.5 py-2 text-[13px] leading-5 text-[var(--ed-text)] outline-none transition-colors duration-200 ease-out placeholder:text-[var(--ed-faint)] focus-visible:border-[var(--ed-line-strong)]";

const TRANSITIONS: Array<{ value: TransitionKind; fr: string; en: string }> = [
  { value: "none", fr: "Aucune", en: "None" },
  { value: "fade", fr: "Fondu", en: "Fade" },
  { value: "dissolve", fr: "Fondu enchaîné", en: "Dissolve" },
  { value: "wipe", fr: "Volet", en: "Wipe" },
  { value: "zoom", fr: "Zoom", en: "Zoom" },
];

const TRACK_LABEL: Record<TrackKind, { fr: string; en: string }> = {
  video: { fr: "Vidéo", en: "Video" },
  image: { fr: "Images", en: "Images" },
  voice: { fr: "Voix off", en: "Voiceover" },
  music: { fr: "Musique", en: "Music" },
  subtitle: { fr: "Sous-titres", en: "Subtitles" },
};

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="text-[13px] font-semibold text-[var(--ed-text)]">{children}</h3>;
}

function NumberField({
  label,
  value,
  min,
  max,
  step,
  onBegin,
  onEnd,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onBegin: () => void;
  onEnd: () => void;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const rounded = Number(value.toFixed(2));

  function commit() {
    if (draft !== null && draft.trim() !== "") {
      const parsed = Number(draft.replace(",", "."));
      if (Number.isFinite(parsed)) {
        const clamped = Math.min(max, Math.max(min, parsed));
        if (Math.abs(clamped - value) > 0.0001) onCommit(clamped);
      }
    }
    setDraft(null);
    onEnd();
  }

  return (
    <label className="block space-y-1.5">
      <span className="block text-[13px] text-[var(--ed-muted)]">{label}</span>
      <input
        type="number"
        inputMode="decimal"
        value={draft ?? String(rounded)}
        min={min}
        max={max}
        step={step}
        onFocus={() => {
          setDraft(String(rounded));
          onBegin();
        }}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        className={INPUT}
      />
    </label>
  );
}

function RangeField({
  label,
  valueLabel,
  value,
  min,
  max,
  step,
  onBegin,
  onEnd,
  onChange,
}: {
  label: string;
  valueLabel: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onBegin: () => void;
  onEnd: () => void;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <span className="flex items-center justify-between gap-2 text-[13px] text-[var(--ed-muted)]">
        <span>{label}</span>
        <span className="text-xs tabular-nums text-[var(--ed-text)]">{valueLabel}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onPointerDown={onBegin}
        onPointerUp={onEnd}
        onPointerCancel={onEnd}
        onKeyDown={onBegin}
        onKeyUp={onEnd}
        onBlur={onEnd}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-8 w-full cursor-pointer"
      />
    </label>
  );
}

export function EditorPropertiesPanel({ editor }: { editor: EditorController }) {
  const {
    isEn,
    doc,
    mobilePane,
    selected,
    advanced,
    duration,
    playhead,
    updateClip,
    updateContext,
    beginLiveEdit,
    endLiveEdit,
    splitSelected,
    duplicateSelected,
    deleteSelected,
    selectedClipId,
  } = editor;

  const clip = selected?.clip ?? null;
  const track = selected?.track ?? null;
  const kind = track?.kind ?? null;
  const isSubtitle = kind === "subtitle";
  const hasVisual = kind === "video" || kind === "image";
  const hasAudio = kind === "video" || kind === "voice" || kind === "music";
  const assetName = clip ? doc.assets.find((asset) => asset.id === clip.assetId)?.name ?? null : null;

  function editLabel(field: string) {
    return `${isEn ? "Edit" : "Modifier"} · ${field}`;
  }

  function patch(patchValue: Partial<TimelineClip>, record = false) {
    if (!clip) return;
    updateClip(clip.id, patchValue, record);
  }

  return (
    <aside
      aria-label={isEn ? "Inspector" : "Réglages"}
      className={cn(
        "min-h-0 min-w-0 flex-col overflow-hidden border-l border-[var(--ed-line)] bg-[var(--ed-panel)]",
        mobilePane === "props" ? "flex" : "hidden lg:flex",
      )}
    >
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[var(--ed-line)] px-3">
        <p className="text-[13px] font-semibold text-[var(--ed-text)]">{isEn ? "Inspector" : "Réglages"}</p>
        {track ? (
          <span className="truncate rounded-md bg-white/[0.06] px-2 py-1 text-xs text-[var(--ed-muted)]" title={isEn ? `Track: ${track.name}` : `Piste : ${track.name}`}>
            {track.name}
          </span>
        ) : null}
      </div>

      <div className="zy-ed-scroll min-h-0 flex-1 space-y-5 overflow-y-auto px-3 py-3">
        {clip && track ? (
          <>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <SectionTitle>{isSubtitle ? (isEn ? "Text block" : "Bloc de texte") : isEn ? "Selected clip" : "Plan sélectionné"}</SectionTitle>
                <span className="shrink-0 text-xs tabular-nums text-[var(--ed-muted)]">
                  {isEn ? "starts" : "début"} {formatTimecode(clip.start, doc.fps)}
                </span>
              </div>
              <p className="truncate text-xs text-[var(--ed-muted)]" title={isSubtitle ? clip.text : assetName ?? undefined}>
                {isSubtitle ? clip.text || (isEn ? "Empty text" : "Texte vide") : assetName ?? `${TRACK_LABEL[track.kind][isEn ? "en" : "fr"]} · ${isEn ? "no source" : "sans source"}`}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={isEn ? "Clip actions" : "Actions du plan"}>
              <button
                type="button"
                onClick={splitSelected}
                title={isEn ? "Split at the playhead (S)" : "Couper à la tête de lecture (S)"}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--ed-line)] text-[13px] text-[var(--ed-text)] transition-colors duration-200 ease-out hover:border-[var(--ed-line-strong)] hover:bg-white/[0.05]"
              >
                <Scissors size={13} aria-hidden="true" />
                {isEn ? "Split" : "Couper"}
              </button>
              <button
                type="button"
                onClick={duplicateSelected}
                title={isEn ? "Duplicate clip (Ctrl+D)" : "Dupliquer le plan (Ctrl+D)"}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--ed-line)] text-[13px] text-[var(--ed-text)] transition-colors duration-200 ease-out hover:border-[var(--ed-line-strong)] hover:bg-white/[0.05]"
              >
                <Copy size={13} aria-hidden="true" />
                {isEn ? "Copy" : "Dupl."}
              </button>
              <button
                type="button"
                onClick={deleteSelected}
                title={isEn ? "Delete clip (Delete)" : "Supprimer le plan (Suppr)"}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--ed-line)] text-[13px] text-[var(--ed-text)] transition-colors duration-200 ease-out hover:border-[var(--ed-line-strong)] hover:bg-white/[0.05]"
              >
                <Trash2 size={13} aria-hidden="true" />
                {isEn ? "Delete" : "Suppr."}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <NumberField
                label={isEn ? "Position (s)" : "Position (s)"}
                value={clip.start}
                min={0}
                max={600}
                step={0.1}
                onBegin={() => beginLiveEdit(editLabel(isEn ? "Position" : "Position"))}
                onEnd={endLiveEdit}
                onCommit={(value) => patch({ start: clampClipStart(value) })}
              />
              <NumberField
                label={isEn ? "Duration (s)" : "Durée (s)"}
                value={clipDuration(clip)}
                min={0.2}
                max={600}
                step={0.1}
                onBegin={() => beginLiveEdit(editLabel(isEn ? "Duration" : "Durée"))}
                onEnd={endLiveEdit}
                onCommit={(value) =>
                  patch(
                    isSubtitle
                      ? { outPoint: Math.max(0.2, value) }
                      : { outPoint: clip.inPoint + value * Math.max(0.25, clip.speed) },
                  )
                }
              />
            </div>

            {isSubtitle ? (
              <div className="space-y-3">
                <label className="block space-y-1.5">
                  <span className="block text-[13px] text-[var(--ed-muted)]">{isEn ? "Text" : "Texte"}</span>
                  <textarea
                    value={clip.text}
                    rows={3}
                    maxLength={400}
                    placeholder={isEn ? "Text shown on screen…" : "Texte affiché à l’écran…"}
                    onFocus={() => beginLiveEdit(editLabel(isEn ? "Text" : "Texte"))}
                    onChange={(event) => patch({ text: event.target.value })}
                    onBlur={endLiveEdit}
                    className={TEXTAREA}
                  />
                </label>
                <RangeField
                  label={isEn ? "Size" : "Taille"}
                  valueLabel={`${clip.style.size} px`}
                  value={clip.style.size}
                  min={16}
                  max={64}
                  step={1}
                  onBegin={() => beginLiveEdit(editLabel(isEn ? "Text size" : "Taille du texte"))}
                  onEnd={endLiveEdit}
                  onChange={(value) => patch({ style: { ...clip.style, size: value } })}
                />
                <label className="block space-y-1.5">
                  <span className="block text-[13px] text-[var(--ed-muted)]">{isEn ? "Position on screen" : "Position à l’écran"}</span>
                  <select
                    value={clip.style.position}
                    onChange={(event) => patch({ style: { ...clip.style, position: event.target.value as TimelineClip["style"]["position"] } }, true)}
                    className={INPUT}
                  >
                    <option value="top">{isEn ? "Top" : "Haut"}</option>
                    <option value="center">{isEn ? "Center" : "Centre"}</option>
                    <option value="bottom">{isEn ? "Bottom" : "Bas"}</option>
                  </select>
                </label>

                {advanced ? (
                  <div className="space-y-3 border-t border-[var(--ed-line)] pt-3">
                    <SectionTitle>{isEn ? "Text style (advanced)" : "Style du texte (avancé)"}</SectionTitle>
                    <label className="block space-y-1.5">
                      <span className="block text-[13px] text-[var(--ed-muted)]">{isEn ? "Font" : "Police"}</span>
                      <select
                        value={clip.style.font}
                        onChange={(event) => patch({ style: { ...clip.style, font: event.target.value } }, true)}
                        className={INPUT}
                      >
                        {["Arial", "Georgia", "Verdana", "Impact"].map((font) => (
                          <option key={font} value={font}>
                            {font}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] text-[var(--ed-muted)]">{isEn ? "Text color" : "Couleur du texte"}</span>
                      <input
                        type="color"
                        value={clip.style.color}
                        aria-label={isEn ? "Text color" : "Couleur du texte"}
                        title={isEn ? "Text color" : "Couleur du texte"}
                        onChange={(event) => patch({ style: { ...clip.style, color: event.target.value } }, true)}
                        className="h-8 w-12 cursor-pointer rounded-md border border-[var(--ed-line)] bg-[var(--ed-bg)] p-0.5"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] text-[var(--ed-muted)]">{isEn ? "Outline" : "Contour"}</span>
                      <input
                        type="color"
                        value={clip.style.outline}
                        aria-label={isEn ? "Outline color" : "Couleur du contour"}
                        title={isEn ? "Outline color" : "Couleur du contour"}
                        onChange={(event) => patch({ style: { ...clip.style, outline: event.target.value } }, true)}
                        className="h-8 w-12 cursor-pointer rounded-md border border-[var(--ed-line)] bg-[var(--ed-bg)] p-0.5"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] text-[var(--ed-muted)]">{isEn ? "Background" : "Fond"}</span>
                      <span className="flex items-center gap-1.5">
                        {clip.style.background ? (
                          <button
                            type="button"
                            onClick={() => patch({ style: { ...clip.style, background: "" } }, true)}
                            title={isEn ? "Remove background" : "Retirer le fond"}
                            className="h-8 rounded-lg border border-[var(--ed-line)] px-2 text-xs text-[var(--ed-text)] transition-colors duration-200 ease-out hover:bg-white/[0.05]"
                          >
                            {isEn ? "None" : "Aucun"}
                          </button>
                        ) : null}
                        <input
                          type="color"
                          value={clip.style.background || "#000000"}
                          aria-label={isEn ? "Background color" : "Couleur du fond"}
                          title={isEn ? "Background color" : "Couleur du fond"}
                          onChange={(event) => patch({ style: { ...clip.style, background: event.target.value } }, true)}
                          className="h-8 w-12 cursor-pointer rounded-md border border-[var(--ed-line)] bg-[var(--ed-bg)] p-0.5"
                        />
                      </span>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="space-y-3">
                {hasVisual ? (
                  <>
                    <RangeField
                      label={isEn ? "Size" : "Taille"}
                      valueLabel={`${Math.round(clip.scale * 100)} %`}
                      value={clip.scale}
                      min={0.5}
                      max={2}
                      step={0.01}
                      onBegin={() => beginLiveEdit(editLabel(isEn ? "Size" : "Taille"))}
                      onEnd={endLiveEdit}
                      onChange={(value) => patch({ scale: value })}
                    />
                    <RangeField
                      label={isEn ? "Opacity" : "Opacité"}
                      valueLabel={`${Math.round(clip.opacity * 100)} %`}
                      value={clip.opacity}
                      min={0}
                      max={1}
                      step={0.01}
                      onBegin={() => beginLiveEdit(editLabel(isEn ? "Opacity" : "Opacité"))}
                      onEnd={endLiveEdit}
                      onChange={(value) => patch({ opacity: value })}
                    />
                  </>
                ) : null}
                {hasAudio ? (
                  <RangeField
                    label={isEn ? "Volume" : "Volume"}
                    valueLabel={`${Math.round(clip.volume * 100)} %`}
                    value={clip.volume}
                    min={0}
                    max={1.5}
                    step={0.01}
                    onBegin={() => beginLiveEdit(editLabel(isEn ? "Volume" : "Volume"))}
                    onEnd={endLiveEdit}
                    onChange={(value) => patch({ volume: value })}
                  />
                ) : null}
                <RangeField
                  label={isEn ? "Speed" : "Vitesse"}
                  valueLabel={`${clip.speed.toFixed(2)} ×`}
                  value={clip.speed}
                  min={0.25}
                  max={3}
                  step={0.05}
                  onBegin={() => beginLiveEdit(editLabel(isEn ? "Speed" : "Vitesse"))}
                  onEnd={endLiveEdit}
                  onChange={(value) => patch({ speed: value })}
                />

                {advanced ? (
                  <div className="space-y-3 border-t border-[var(--ed-line)] pt-3">
                    <SectionTitle>{isEn ? "Advanced" : "Avancé"}</SectionTitle>
                    <RangeField
                      label={isEn ? "Fade in" : "Fondu d’entrée"}
                      valueLabel={`${clip.fadeIn.toFixed(2)} s`}
                      value={clip.fadeIn}
                      min={0}
                      max={3}
                      step={0.05}
                      onBegin={() => beginLiveEdit(editLabel(isEn ? "Fade in" : "Fondu d’entrée"))}
                      onEnd={endLiveEdit}
                      onChange={(value) => patch({ fadeIn: value })}
                    />
                    <RangeField
                      label={isEn ? "Fade out" : "Fondu de sortie"}
                      valueLabel={`${clip.fadeOut.toFixed(2)} s`}
                      value={clip.fadeOut}
                      min={0}
                      max={3}
                      step={0.05}
                      onBegin={() => beginLiveEdit(editLabel(isEn ? "Fade out" : "Fondu de sortie"))}
                      onEnd={endLiveEdit}
                      onChange={(value) => patch({ fadeOut: value })}
                    />
                    {hasVisual ? (
                      <>
                        <RangeField
                          label={isEn ? "Brightness" : "Luminosité"}
                          valueLabel={`${clip.brightness >= 0 ? "+" : ""}${Math.round(clip.brightness * 100)} %`}
                          value={clip.brightness}
                          min={-0.5}
                          max={0.5}
                          step={0.01}
                          onBegin={() => beginLiveEdit(editLabel(isEn ? "Brightness" : "Luminosité"))}
                          onEnd={endLiveEdit}
                          onChange={(value) => patch({ brightness: value })}
                        />
                        <RangeField
                          label={isEn ? "Contrast" : "Contraste"}
                          valueLabel={`${Math.round(clip.contrast * 100)} %`}
                          value={clip.contrast}
                          min={0.5}
                          max={2}
                          step={0.01}
                          onBegin={() => beginLiveEdit(editLabel(isEn ? "Contrast" : "Contraste"))}
                          onEnd={endLiveEdit}
                          onChange={(value) => patch({ contrast: value })}
                        />
                        <RangeField
                          label={isEn ? "Saturation" : "Saturation"}
                          valueLabel={`${Math.round(clip.saturation * 100)} %`}
                          value={clip.saturation}
                          min={0}
                          max={2}
                          step={0.01}
                          onBegin={() => beginLiveEdit(editLabel(isEn ? "Saturation" : "Saturation"))}
                          onEnd={endLiveEdit}
                          onChange={(value) => patch({ saturation: value })}
                        />
                        <RangeField
                          label={isEn ? "Blur" : "Flou"}
                          valueLabel={`${clip.blur.toFixed(1)} px`}
                          value={clip.blur}
                          min={0}
                          max={10}
                          step={0.5}
                          onBegin={() => beginLiveEdit(editLabel(isEn ? "Blur" : "Flou"))}
                          onEnd={endLiveEdit}
                          onChange={(value) => patch({ blur: value })}
                        />
                        <label className="block space-y-1.5">
                          <span className="block text-[13px] text-[var(--ed-muted)]">{isEn ? "Transition (end of clip)" : "Transition (fin du plan)"}</span>
                          <select
                            value={clip.transition}
                            onChange={(event) => patch({ transition: event.target.value as TransitionKind }, true)}
                            className={INPUT}
                          >
                            {TRANSITIONS.map((item) => (
                              <option key={item.value} value={item.value}>
                                {isEn ? item.en : item.fr}
                              </option>
                            ))}
                          </select>
                        </label>
                        {clip.transition !== "none" ? (
                          <RangeField
                            label={isEn ? "Transition duration" : "Durée de la transition"}
                            valueLabel={`${clip.transitionDuration.toFixed(2)} s`}
                            value={clip.transitionDuration}
                            min={0.1}
                            max={2}
                            step={0.05}
                            onBegin={() => beginLiveEdit(editLabel(isEn ? "Transition duration" : "Durée de la transition"))}
                            onEnd={endLiveEdit}
                            onChange={(value) => patch({ transitionDuration: value })}
                          />
                        ) : null}
                      </>
                    ) : null}
                    {kind === "music" ? (
                      <label className="flex items-center justify-between gap-2 text-[13px] text-[var(--ed-muted)]">
                        <span>{isEn ? "Loop the music" : "Boucler la musique"}</span>
                        <input
                          type="checkbox"
                          checked={clip.loop}
                          onChange={(event) => patch({ loop: event.target.checked }, true)}
                          className="size-4 accent-[#a9b8cc]"
                        />
                      </label>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}

            <p className="text-xs leading-5 text-[var(--ed-faint)]">
              <kbd className="rounded border border-[var(--ed-line)] px-1 font-sans">S</kbd> {isEn ? "split at the playhead" : "coupe à la tête de lecture"} ·{" "}
              <kbd className="rounded border border-[var(--ed-line)] px-1 font-sans">Ctrl+D</kbd> {isEn ? "duplicate" : "duplique"} ·{" "}
              <kbd className="rounded border border-[var(--ed-line)] px-1 font-sans">Suppr</kbd> {isEn ? "delete" : "supprime"}
            </p>
          </>
        ) : (
          <div className="space-y-3">
            <div className="rounded-xl border border-dashed border-[var(--ed-line-strong)] px-3 py-4">
              <p className="text-[13px] font-medium text-[var(--ed-text)]">
                {isEn ? "No clip selected" : "Aucun plan sélectionné"}
              </p>
              <p className="mt-1 text-xs leading-5 text-[var(--ed-muted)]">
                {isEn
                  ? "Click a block on the timeline to adjust its position, size, volume, opacity, speed or text. The playhead is at "
                  : "Clique sur un bloc de la timeline pour régler sa position, sa taille, son volume, son opacité, sa vitesse ou son texte. Tête de lecture : "}
                <span className="tabular-nums text-[var(--ed-text)]">{formatTimecode(playhead, doc.fps)}</span>.
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-1.5">
              {[
                { label: isEn ? "Format" : "Format", value: `${doc.ratio} · ${doc.resolution}` },
                { label: isEn ? "Frame rate" : "Cadence", value: `${doc.fps} ${isEn ? "fps" : "i/s"}` },
                { label: isEn ? "Duration" : "Durée", value: formatTimecode(duration, doc.fps) },
                { label: isEn ? "Tracks" : "Pistes", value: String(doc.tracks.length) },
                { label: isEn ? "Clips" : "Plans", value: String(doc.tracks.reduce((total, item) => total + item.clips.length, 0)) },
                { label: isEn ? "Selection" : "Sélection", value: selectedClipId ? (isEn ? "1 clip" : "1 plan") : (isEn ? "None" : "Aucune") },
              ].map((fact) => (
                <div key={fact.label} className="rounded-lg border border-[var(--ed-line)] bg-[var(--ed-bg)]/50 px-2.5 py-2">
                  <dt className="text-xs text-[var(--ed-muted)]">{fact.label}</dt>
                  <dd className="mt-0.5 truncate text-[13px] tabular-nums text-[var(--ed-text)]" title={fact.value}>
                    {fact.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        <div className="space-y-3 border-t border-[var(--ed-line)] pt-4">
          <div>
            <SectionTitle>{isEn ? "Project context" : "Contexte du projet"}</SectionTitle>
            <p className="mt-1 text-xs leading-5 text-[var(--ed-muted)]">
              {isEn
                ? "Sent to the assistant with every command. It never edits the timeline by itself."
                : "Transmis à l’assistant à chaque commande. Il ne modifie jamais la timeline tout seul."}
            </p>
          </div>
          <label className="block space-y-1.5">
            <span className="block text-[13px] text-[var(--ed-muted)]">{isEn ? "Tone" : "Ton"}</span>
            <input
              type="text"
              value={doc.context.tone}
              maxLength={160}
              placeholder={isEn ? "Direct, warm, no jargon" : "Direct, chaleureux, sans jargon"}
              onFocus={() => beginLiveEdit(isEn ? "Project context · tone" : "Contexte · ton")}
              onChange={(event) => updateContext({ tone: event.target.value }, undefined, false)}
              onBlur={endLiveEdit}
              className={INPUT}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="block text-[13px] text-[var(--ed-muted)]">{isEn ? "Brand rules" : "Règles de marque"}</span>
            <textarea
              value={doc.context.brandRules}
              rows={2}
              maxLength={1200}
              placeholder={isEn ? "E.g. logo bottom-right, never red, always say “our clients”…" : "Ex. : logo en bas à droite, jamais de rouge, toujours dire « nos clients »…"}
              onFocus={() => beginLiveEdit(isEn ? "Project context · brand rules" : "Contexte · règles de marque")}
              onChange={(event) => updateContext({ brandRules: event.target.value }, undefined, false)}
              onBlur={endLiveEdit}
              className={TEXTAREA}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="block text-[13px] text-[var(--ed-muted)]">{isEn ? "Editing constraints" : "Contraintes de montage"}</span>
            <textarea
              value={doc.context.constraints}
              rows={2}
              maxLength={800}
              placeholder={isEn ? "E.g. 2 lines max, 42 characters per line…" : "Ex. : 2 lignes max, 42 caractères par ligne…"}
              onFocus={() => beginLiveEdit(isEn ? "Project context · constraints" : "Contexte · contraintes")}
              onChange={(event) => updateContext({ constraints: event.target.value }, undefined, false)}
              onBlur={endLiveEdit}
              className={TEXTAREA}
            />
          </label>
        </div>
      </div>
    </aside>
  );
}
