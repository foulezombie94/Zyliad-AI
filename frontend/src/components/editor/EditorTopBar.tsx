"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  History,
  Loader2,
  Redo2,
  Share2,
  Sparkles,
  Undo2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { EditorController } from "@/components/editor/editorController";

export function EditorTopBar({
  editor,
  workspace = "edit",
  onWorkspace,
}: {
  editor: EditorController;
  workspace?: "edit" | "audio" | "color" | "preview";
  onWorkspace?: (workspace: "edit" | "audio" | "color" | "preview") => void;
}) {
  const {
    isEn, doc, past, future, undo, redo, undoLabel, redoLabel, saveState, jumpToHistory, setTitle, beginLiveEdit, endLiveEdit,
    advanced, setAdvanced, aiOpen, setAiOpen, aiProposal, setMobilePane,
    exportJob, exportOpen, startExport, openExportPanel, closeExportPanel, cancelExport, retryExport, downloadUrl,
    exporting, error,
  } = editor;
  const [panel, setPanel] = useState<"history" | "share" | null>(null);
  const [copied, setCopied] = useState(false);
  const shareInputRef = useRef<HTMLInputElement>(null);
  const copiedTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!panel) return;
    function onDown(event: PointerEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-ed-popover]")) return;
      setPanel(null);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setPanel(null);
    }
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [panel]);

  useEffect(() => {
    return () => {
      if (copiedTimer.current) window.clearTimeout(copiedTimer.current);
    };
  }, []);

  const hasClips = doc.tracks.some((track) => track.clips.length > 0);
  const saveLabel =
    saveState === "saving"
      ? isEn ? "Saving…" : "Enregistrement…"
      : saveState === "dirty"
        ? isEn ? "Unsaved changes" : "Modifications non enregistrées"
        : isEn ? "Saved" : "Enregistré";
  const shareUrl =
    typeof window === "undefined"
      ? ""
      : `${window.location.origin}/studio/edit${doc.projectId ? `?project=${encodeURIComponent(doc.projectId)}` : ""}`;

  async function copyShareLink() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(shareUrl);
      ok = true;
    } catch {
      try {
        shareInputRef.current?.select();
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
    }
    setCopied(ok);
    if (copiedTimer.current) window.clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => setCopied(false), 2200);
  }

  function exportPercent() {
    return Math.round(Math.min(1, Math.max(0, exportJob?.progress ?? 0)) * 100);
  }

  function exportStatusLabel(status: string) {
    if (status === "queued") return isEn ? "Queued on the render server" : "En file d’attente sur le serveur de rendu";
    if (status === "running") return isEn ? "Rendering on the server…" : "Rendu en cours sur le serveur…";
    if (status === "cancel_requested") return isEn ? "Cancelling…" : "Annulation…";
    if (status === "completed") return isEn ? "Export complete" : "Export terminé";
    if (status === "failed") return isEn ? "Export failed" : "Échec de l’export";
    if (status === "cancelled" || status === "canceled") return isEn ? "Export cancelled" : "Export annulé";
    return status;
  }

  function toggleAi() {
    const next = !aiOpen;
    setAiOpen(next);
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
      setMobilePane(next ? "ai" : "preview");
    }
  }

  return (
    <header className="relative z-40 flex shrink-0 flex-wrap items-center gap-x-2 gap-y-2 border-b border-[var(--ed-line)] bg-[var(--ed-panel)] px-2 py-2 sm:px-3">
      <div className="flex min-w-0 flex-1 basis-[190px] items-center gap-1">
        <Link
          href="/studio"
          title={isEn ? "Back to studio home" : "Retour à l’accueil studio"}
          aria-label={isEn ? "Back to studio home" : "Retour à l’accueil studio"}
          className="grid size-8 shrink-0 place-items-center rounded-lg text-[var(--ed-muted)] transition-colors duration-200 ease-out hover:bg-white/[0.06] hover:text-[var(--ed-text)]"
        >
          <ArrowLeft size={16} />
        </Link>
        <input
          value={doc.title}
          aria-label={isEn ? "Project name" : "Nom du projet"}
          title={isEn ? "Rename the project" : "Renommer le projet"}
          maxLength={80}
          onFocus={() => beginLiveEdit(isEn ? "Rename project" : "Renommer le projet")}
          onChange={(event) => setTitle(event.target.value)}
          onBlur={endLiveEdit}
          className="h-8 w-full min-w-0 truncate rounded-lg border border-transparent bg-transparent px-1.5 text-sm font-medium text-[var(--ed-text)] outline-none transition-colors duration-200 ease-out hover:bg-white/[0.04] focus-visible:border-[var(--ed-line-strong)] focus-visible:bg-white/[0.05]"
        />
        <span
          className="flex shrink-0 items-center gap-1.5 pr-1 text-xs text-[var(--ed-muted)]"
          title={saveLabel}
          aria-live="polite"
        >
          <span
            className={cn(
              "size-1.5 shrink-0 rounded-full",
              saveState === "saved" ? "bg-[#62d39c]" : saveState === "saving" ? "animate-pulse bg-[#f0b45a]" : "bg-[#f0b45a]",
            )}
          />
          <span className="hidden md:inline">{saveLabel}</span>
          <span className="sr-only md:hidden">{saveLabel}</span>
        </span>
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          onClick={undo}
          disabled={past.length === 0}
          title={undoLabel ? `${isEn ? "Undo" : "Annuler"} : ${undoLabel} (Ctrl+Z)` : isEn ? "Nothing to undo" : "Rien à annuler"}
          aria-label={undoLabel ? `${isEn ? "Undo" : "Annuler"} : ${undoLabel}` : isEn ? "Undo" : "Annuler"}
          className="grid size-8 place-items-center rounded-lg border border-[var(--ed-line)] text-[var(--ed-muted)] transition-colors duration-200 ease-out hover:border-[var(--ed-line-strong)] hover:text-[var(--ed-text)] disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-[var(--ed-line)]"
        >
          <Undo2 size={15} />
        </button>
        <button
          type="button"
          onClick={redo}
          disabled={future.length === 0}
          title={redoLabel ? `${isEn ? "Redo" : "Rétablir"} : ${redoLabel} (Ctrl+Maj+Z)` : isEn ? "Nothing to redo" : "Rien à rétablir"}
          aria-label={redoLabel ? `${isEn ? "Redo" : "Rétablir"} : ${redoLabel}` : isEn ? "Redo" : "Rétablir"}
          className="grid size-8 place-items-center rounded-lg border border-[var(--ed-line)] text-[var(--ed-muted)] transition-colors duration-200 ease-out hover:border-[var(--ed-line-strong)] hover:text-[var(--ed-text)] disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-[var(--ed-line)]"
        >
          <Redo2 size={15} />
        </button>

        <div className="relative" data-ed-popover>
          <button
            type="button"
            onClick={() => setPanel(panel === "history" ? null : "history")}
            aria-expanded={panel === "history"}
            aria-haspopup="dialog"
            title={isEn ? "Named edit history" : "Historique nommé des modifications"}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 text-[13px] transition-colors duration-200 ease-out",
              panel === "history"
                ? "border-[var(--ed-line-strong)] bg-white/[0.08] text-[var(--ed-text)]"
                : "border-[var(--ed-line)] text-[var(--ed-muted)] hover:border-[var(--ed-line-strong)] hover:text-[var(--ed-text)]",
            )}
          >
            <History size={15} />
            <span className="hidden xl:inline">{isEn ? "History" : "Historique"}</span>
          </button>
          {panel === "history" ? (
            <div
              role="dialog"
              aria-label={isEn ? "Edit history" : "Historique des modifications"}
              className="absolute right-0 top-full z-50 mt-2 w-72 overflow-hidden rounded-xl border border-[var(--ed-line-strong)] bg-[#161d28] shadow-2xl shadow-black/50"
            >
              <p className="px-3 pb-1 pt-2.5 text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--ed-faint)]">
                {isEn ? "Edit history" : "Historique des modifications"}
              </p>
              <div className="zy-ed-scroll max-h-72 overflow-y-auto p-1.5">
                <div className="flex items-center gap-2 rounded-lg bg-white/[0.06] px-2.5 py-2 text-[13px] text-[var(--ed-text)]">
                  <span className="size-1.5 shrink-0 rounded-full bg-[var(--ed-accent)]" />
                  {isEn ? "Current state" : "État actuel"}
                </div>
                {[...past].reverse().map((entry, reverseIndex) => {
                  const index = past.length - 1 - reverseIndex;
                  return (
                    <button
                      key={`${entry.at}-${index}`}
                      type="button"
                      onClick={() => {
                        jumpToHistory(index);
                        setPanel(null);
                      }}
                      title={isEn ? `Restore: ${entry.label}` : `Restaurer : ${entry.label}`}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-[var(--ed-muted)] transition-colors duration-200 ease-out hover:bg-white/[0.05] hover:text-[var(--ed-text)]"
                    >
                      <span className="truncate">{entry.label}</span>
                      <span className="shrink-0 text-[11px] tabular-nums text-[var(--ed-faint)]">
                        {new Date(entry.at).toLocaleTimeString(isEn ? "en-GB" : "fr-FR", { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </button>
                  );
                })}
                {past.length === 0 ? (
                  <p className="px-2.5 py-2 text-xs text-[var(--ed-faint)]">
                    {isEn ? "No edit yet." : "Aucune modification pour l’instant."}
                  </p>
                ) : null}
              </div>
              <p className="border-t border-[var(--ed-line)] px-3 py-2 text-[11px] text-[var(--ed-faint)]">
                {isEn ? "Each edit is named and undoable · Ctrl+Z / Ctrl+Shift+Z" : "Chaque modification est nommée et annulable · Ctrl+Z / Ctrl+Maj+Z"}
              </p>
            </div>
          ) : null}
        </div>

        <div
          className="flex h-8 items-center rounded-lg border border-[var(--ed-line)] bg-[var(--ed-bg)] p-0.5"
          role="tablist"
          aria-label={isEn ? "Editor workspaces" : "Espaces de l’éditeur"}
        >
          {(
            [
              ["edit", isEn ? "Edit" : "Montage"],
              ["audio", "Audio"],
              ["color", isEn ? "Color" : "Couleur"],
              ["preview", isEn ? "Preview" : "Aperçu"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={workspace === id}
              onClick={() => onWorkspace?.(id)}
              className={cn(
                "h-7 rounded-md px-2 text-xs transition-colors duration-200 ease-out",
                workspace === id ? "bg-white/[0.11] text-[var(--ed-text)]" : "text-[var(--ed-muted)] hover:text-[var(--ed-text)]",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div
          className="flex h-8 items-center rounded-lg border border-[var(--ed-line)] bg-[var(--ed-bg)] p-0.5"
          role="group"
          aria-label={isEn ? "Interface mode" : "Mode d’interface"}
        >
          <button
            type="button"
            aria-pressed={!advanced}
            onClick={() => setAdvanced(false)}
            title={isEn ? "Simple: hides advanced settings (effects, fades, speed)" : "Simple : masque les réglages avancés (effets, fondus, vitesse)"}
            className={cn(
              "h-7 rounded-md px-2 text-xs transition-colors duration-200 ease-out",
              !advanced ? "bg-white/[0.11] text-[var(--ed-text)]" : "text-[var(--ed-muted)] hover:text-[var(--ed-text)]",
            )}
          >
            {isEn ? "Simple" : "Simple"}
          </button>
          <button
            type="button"
            aria-pressed={advanced}
            onClick={() => setAdvanced(true)}
            title={isEn ? "Advanced: shows every setting and effect" : "Avancé : affiche tous les réglages et effets"}
            className={cn(
              "h-7 rounded-md px-2 text-xs transition-colors duration-200 ease-out",
              advanced ? "bg-white/[0.11] text-[var(--ed-text)]" : "text-[var(--ed-muted)] hover:text-[var(--ed-text)]",
            )}
          >
            {isEn ? "Advanced" : "Avancé"}
          </button>
        </div>

        <button
          type="button"
          onClick={toggleAi}
          aria-pressed={aiOpen}
          title={aiOpen ? (isEn ? "Collapse AI assistant" : "Replier l’assistant IA") : isEn ? "Open AI assistant" : "Ouvrir l’assistant IA"}
          className={cn(
            "relative inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 text-[13px] transition-colors duration-200 ease-out",
            aiOpen
              ? "border-[var(--ed-line-strong)] bg-white/[0.08] text-[var(--ed-text)]"
              : "border-[var(--ed-line)] text-[var(--ed-muted)] hover:border-[var(--ed-line-strong)] hover:text-[var(--ed-text)]",
          )}
        >
          <Sparkles size={14} />
          <span className="hidden md:inline">{isEn ? "AI assistant" : "Assistant IA"}</span>
          {aiProposal && !aiOpen ? (
            <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-[var(--ed-accent)]" aria-hidden="true" />
          ) : null}
        </button>

        <div className="relative" data-ed-popover>
          <button
            type="button"
            onClick={() => {
              setCopied(false);
              setPanel(panel === "share" ? null : "share");
            }}
            aria-expanded={panel === "share"}
            aria-haspopup="dialog"
            title={isEn ? "Share a link to this edit" : "Partager un lien vers ce montage"}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 text-[13px] transition-colors duration-200 ease-out",
              panel === "share"
                ? "border-[var(--ed-line-strong)] bg-white/[0.08] text-[var(--ed-text)]"
                : "border-[var(--ed-line)] text-[var(--ed-muted)] hover:border-[var(--ed-line-strong)] hover:text-[var(--ed-text)]",
            )}
          >
            <Share2 size={14} />
            <span className="hidden sm:inline">{isEn ? "Share" : "Partager"}</span>
          </button>
          {panel === "share" ? (
            <div
              role="dialog"
              aria-label={isEn ? "Share this edit" : "Partager ce montage"}
              className="absolute right-0 top-full z-50 mt-2 w-[min(320px,calc(100vw-1rem))] rounded-xl border border-[var(--ed-line-strong)] bg-[#161d28] p-3 shadow-2xl shadow-black/50"
            >
              <p className="text-[13px] font-medium text-[var(--ed-text)]">{isEn ? "Project link" : "Lien du projet"}</p>
              <p className="mt-1 text-xs leading-5 text-[var(--ed-muted)]">
                {isEn
                  ? "Only studio members with access to this project can open the link."
                  : "Seuls les membres du studio ayant accès à ce projet peuvent ouvrir le lien."}
              </p>
              <div className="mt-2.5 flex items-center gap-1.5">
                <input
                  ref={shareInputRef}
                  readOnly
                  value={shareUrl}
                  aria-label={isEn ? "Project link" : "Lien du projet"}
                  onFocus={(event) => event.currentTarget.select()}
                  className="h-8 min-w-0 flex-1 rounded-lg border border-[var(--ed-line)] bg-[var(--ed-bg)] px-2 text-xs text-[var(--ed-text)] outline-none focus-visible:border-[var(--ed-line-strong)]"
                />
                <button
                  type="button"
                  onClick={() => void copyShareLink()}
                  title={isEn ? "Copy link" : "Copier le lien"}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--ed-line-strong)] px-2.5 text-xs text-[var(--ed-text)] transition-colors duration-200 ease-out hover:bg-white/[0.06]"
                >
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  {copied ? (isEn ? "Copied" : "Copié") : isEn ? "Copy" : "Copier"}
                </button>
              </div>
              {!doc.projectId ? (
                <p className="mt-2 text-[11px] leading-4 text-[var(--ed-faint)]">
                  {isEn
                    ? "This edit is not attached to a film yet: the link opens a blank editor."
                    : "Ce montage n’est rattaché à aucun film : le lien ouvre un éditeur vierge."}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => {
            if (exporting) openExportPanel();
            else void startExport();
          }}
          disabled={!exporting && !hasClips}
          title={
            exporting
              ? isEn ? "Show export progress" : "Afficher la progression de l’export"
              : hasClips
                ? isEn ? "Export an MP4 (server render)" : "Exporter un MP4 (rendu serveur)"
                : isEn ? "Add a clip to the timeline first" : "Ajoute d’abord un plan sur la timeline"
          }
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--ed-accent)] px-3 text-[13px] font-semibold text-[var(--ed-accent-ink)] transition-colors duration-200 ease-out hover:bg-[var(--ed-accent-strong)] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-[var(--ed-accent)]"
        >
          {exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
          {exporting ? `${isEn ? "Export" : "Export"} ${exportPercent()} %` : isEn ? "Export" : "Exporter"}
        </button>
      </div>

      {exportOpen ? (
        <div
          role="dialog"
          aria-label={isEn ? "Export status" : "Suivi de l’export"}
          data-ed-popover
          className="absolute right-2 top-full z-50 mt-1.5 w-[min(330px,calc(100vw-1rem))] rounded-xl border border-[var(--ed-line-strong)] bg-[#161d28] p-3 text-[var(--ed-text)] shadow-2xl shadow-black/50 sm:right-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[13px] font-medium">{isEn ? "Export" : "Export"}</p>
              <p className="mt-0.5 text-xs text-[var(--ed-muted)]">
                MP4 · {doc.ratio} · {doc.resolution} · {doc.fps} {isEn ? "fps" : "i/s"}
              </p>
            </div>
            <button
              type="button"
              onClick={closeExportPanel}
              aria-label={exporting ? (isEn ? "Hide export panel" : "Masquer le suivi de l’export") : isEn ? "Close export panel" : "Fermer le suivi de l’export"}
              title={exporting ? (isEn ? "Hide (the export keeps running)" : "Masquer (l’export continue en arrière-plan)") : isEn ? "Close" : "Fermer"}
              className="grid size-7 shrink-0 place-items-center rounded-lg text-[var(--ed-muted)] transition-colors duration-200 ease-out hover:bg-white/[0.06] hover:text-[var(--ed-text)]"
            >
              <X size={14} />
            </button>
          </div>
          {exportJob ? (
            <>
              <p className="mt-2.5 text-[13px] text-[var(--ed-text)]">{exportStatusLabel(exportJob.status)}</p>
              <div
                className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.08]"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={exportPercent()}
                aria-label={isEn ? "Export progress" : "Progression de l’export"}
              >
                <div
                  className="h-full rounded-full bg-[var(--ed-accent)] transition-[width] duration-300 ease-out"
                  style={{ width: `${exportPercent()}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-xs tabular-nums text-[var(--ed-muted)]">
                <span>{exportPercent()} %</span>
                <span>{((exportJob.elapsed_ms ?? 0) / 1000).toFixed(1)} s</span>
              </div>
              {exportJob.error ? <p className="mt-2 break-words text-xs leading-5 text-[#ff9b8e]">{exportJob.error}</p> : null}
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {exporting ? (
                  <button
                    type="button"
                    onClick={() => void cancelExport()}
                    disabled={exportJob.status === "cancel_requested"}
                    title={isEn ? "Cancel export" : "Annuler l’export"}
                    className="inline-flex h-8 items-center rounded-lg border border-[var(--ed-line-strong)] px-2.5 text-xs text-[var(--ed-text)] transition-colors duration-200 ease-out hover:bg-white/[0.06] disabled:opacity-50"
                  >
                    {exportJob.status === "cancel_requested" ? (isEn ? "Cancelling…" : "Annulation…") : isEn ? "Cancel" : "Annuler"}
                  </button>
                ) : null}
                {exportJob.status === "failed" || exportJob.status === "cancelled" || exportJob.status === "canceled" ? (
                  <button
                    type="button"
                    onClick={() => void retryExport()}
                    title={isEn ? "Retry export" : "Relancer l’export"}
                    className="inline-flex h-8 items-center rounded-lg bg-[var(--ed-accent)] px-2.5 text-xs font-semibold text-[var(--ed-accent-ink)] transition-colors duration-200 ease-out hover:bg-[var(--ed-accent-strong)]"
                  >
                    {isEn ? "Retry" : "Réessayer"}
                  </button>
                ) : null}
                {exportJob.status === "completed" && downloadUrl ? (
                  <a
                    href={downloadUrl}
                    download
                    title={isEn ? "Download the MP4" : "Télécharger le MP4"}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--ed-accent)] px-2.5 text-xs font-semibold text-[var(--ed-accent-ink)] transition-colors duration-200 ease-out hover:bg-[var(--ed-accent-strong)]"
                  >
                    <Download size={13} />
                    {isEn ? "Download MP4" : "Télécharger le MP4"}
                  </a>
                ) : null}
                {exportJob.status === "completed" && !downloadUrl ? (
                  <span className="text-xs text-[var(--ed-muted)]">{isEn ? "Preparing download link…" : "Préparation du lien de téléchargement…"}</span>
                ) : null}
              </div>
              <p className="mt-2.5 text-[11px] leading-4 text-[var(--ed-faint)]">
                {exporting
                  ? isEn
                    ? "You can hide this panel: the server render keeps running."
                    : "Tu peux masquer ce panneau : le rendu serveur continue."
                  : isEn
                    ? "Rendered on the server from the timeline. Originals stay untouched."
                    : "Rendu côté serveur à partir de la timeline. Les originaux restent intacts."}
              </p>
            </>
          ) : (
            <p className="mt-2 break-words text-xs leading-5 text-[#ff9b8e]">
              {error ?? (isEn ? "No export in progress." : "Aucun export en cours.")}
            </p>
          )}
        </div>
      ) : null}
    </header>
  );
}
