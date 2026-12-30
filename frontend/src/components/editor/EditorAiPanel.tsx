"use client";

import { ArrowUp, Check, Coins, Sparkles, X } from "lucide-react";
import { aiExampleCommands } from "@/lib/editor/aiOps";
import { cn } from "@/lib/utils";
import type { EditorController } from "@/components/editor/editorController";

export function EditorAiPanel({ editor }: { editor: EditorController }) {
  const {
    isEn,
    doc,
    mobilePane,
    setMobilePane,
    aiOpen,
    setAiOpen,
    aiInput,
    setAiInput,
    aiProposal,
    aiFirst,
    clearAiFirst,
    proposeAi,
    applyAi,
    cancelAi,
    editAiCue,
  } = editor;

  const examples = aiExampleCommands(isEn).slice(0, 4);
  const cues = aiProposal?.editableCues ?? [];
  const ops = aiProposal?.ops ?? [];
  const credits = aiProposal?.credits ?? 0;

  function collapse() {
    setAiOpen(false);
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
      setMobilePane("preview");
    }
  }

  function submit() {
    if (!aiInput.trim()) return;
    proposeAi();
  }

  return (
    <aside
      aria-label={isEn ? "AI assistant" : "Assistant IA"}
      className={cn(
        "min-h-0 min-w-0 flex-col overflow-hidden border-r border-[var(--ed-line)] bg-[var(--ed-panel)]",
        mobilePane === "ai" && aiOpen ? "flex" : "hidden",
        aiOpen &&
          "lg:absolute lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-[360px] lg:shadow-2xl lg:shadow-black/50 xl:static xl:z-auto xl:w-[328px] xl:shrink-0 xl:shadow-none 2xl:w-[348px]",
      )}
    >
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[var(--ed-line)] px-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid size-6 shrink-0 place-items-center rounded-md bg-[var(--ed-accent)]/15 text-[var(--ed-accent)]" aria-hidden="true">
            <Sparkles size={14} />
          </span>
          <p className="truncate text-[13px] font-semibold text-[var(--ed-text)]">
            {isEn ? "AI assistant" : "Assistant IA"}
          </p>
        </div>
        <button
          type="button"
          onClick={collapse}
          aria-label={isEn ? "Collapse AI assistant" : "Replier l’assistant IA"}
          title={isEn ? "Collapse AI assistant" : "Replier l’assistant IA"}
          className="grid size-8 shrink-0 place-items-center rounded-lg text-[var(--ed-muted)] transition-colors duration-200 ease-out hover:bg-white/[0.06] hover:text-[var(--ed-text)]"
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>

      <div className="zy-ed-scroll min-h-0 flex-1 space-y-3.5 overflow-y-auto px-3 py-3">
        {aiFirst ? (
          <section
            aria-label={isEn ? "Conversation that opened the editor" : "Échange qui a ouvert l’éditeur"}
            className="rounded-xl border border-[var(--ed-line)] bg-[var(--ed-bg)]/70 p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--ed-faint)]">
                {isEn ? "Starting request" : "Demande de départ"}
              </p>
              <button
                type="button"
                onClick={clearAiFirst}
                title={isEn ? "Hide this starting request" : "Masquer cette demande de départ"}
                aria-label={isEn ? "Hide starting request" : "Masquer la demande de départ"}
                className="grid size-6 place-items-center rounded-md text-[var(--ed-faint)] transition-colors duration-200 ease-out hover:bg-white/[0.06] hover:text-[var(--ed-text)]"
              >
                <X size={12} aria-hidden="true" />
              </button>
            </div>
            <p className="mt-2 max-h-24 overflow-y-auto whitespace-pre-wrap break-words text-[13px] leading-5 text-[var(--ed-text)] zy-ed-scroll">
              {aiFirst.prompt}
            </p>
            {aiFirst.reply ? (
              <>
                <p className="mt-3 text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--ed-faint)]">
                  {isEn ? "Zyliad replied" : "Réponse de Zyliad"}
                </p>
                <p
                  className="mt-1 line-clamp-4 whitespace-pre-wrap break-words text-xs leading-5 text-[var(--ed-muted)]"
                  title={aiFirst.reply}
                >
                  {aiFirst.reply}
                </p>
              </>
            ) : null}
            {aiFirst.tools.length > 0 ? (
              <ul className="mt-2.5 flex flex-wrap gap-1">
                {aiFirst.tools.map((tool, index) => (
                  <li
                    key={`${tool.label}-${index}`}
                    title={tool.summary}
                    className="inline-flex max-w-full items-center gap-1 rounded-md border border-[var(--ed-line)] bg-white/[0.03] px-1.5 py-0.5 text-[11px] leading-4 text-[var(--ed-muted)]"
                  >
                    <span className="truncate">{tool.label}</span>
                    <span className="shrink-0 text-[var(--ed-faint)]">· {tool.status}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ) : null}

        {aiProposal ? (
          <section
            aria-label={isEn ? "Proposed changes" : "Modifications proposées"}
            aria-live="polite"
            className="overflow-hidden rounded-xl border border-[var(--ed-line-strong)] bg-[#18202c]"
          >
            <div className="space-y-1.5 border-b border-[var(--ed-line)] px-3 py-2.5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[13px] font-semibold leading-5 text-[var(--ed-text)]">{aiProposal.title}</p>
                {aiProposal.nextDoc ? (
                  <span
                    title={isEn ? "Preview only: nothing is applied yet" : "Aperçu uniquement : rien n’est appliqué"}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-dashed border-white/25 px-1.5 py-0.5 text-[11px] leading-4 text-[var(--ed-text)]"
                  >
                    <span className="size-1.5 rounded-full bg-[var(--ed-accent)]" aria-hidden="true" />
                    {isEn ? "Preview" : "Aperçu"}
                  </span>
                ) : null}
              </div>
              <p className="text-xs leading-5 text-[var(--ed-muted)]">
                <span className="text-[var(--ed-faint)]">{isEn ? "Scope: " : "Portée : "}</span>
                {aiProposal.scope}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span
                  title={
                    credits > 0
                      ? isEn
                        ? "Estimated credit cost. Nothing is launched from here."
                        : "Coût estimé en crédits. Rien n’est lancé d’ici."
                      : isEn
                        ? "Local timeline edit: 0 credit"
                        : "Modification locale de la timeline : 0 crédit"
                  }
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] leading-4 tabular-nums",
                    credits > 0
                      ? "border border-[#f0b45a]/35 bg-[#f0b45a]/10 text-[#f3c57c]"
                      : "border border-[var(--ed-line)] bg-white/[0.03] text-[var(--ed-muted)]",
                  )}
                >
                  <Coins size={11} aria-hidden="true" />
                  {credits > 0
                    ? isEn
                      ? `${credits} credits (estimate)`
                      : `${credits} crédits (estimation)`
                    : isEn
                      ? "0 credit"
                      : "0 crédit"}
                </span>
                {ops.length > 0 ? (
                  <span className="rounded-md border border-[var(--ed-line)] bg-white/[0.03] px-1.5 py-0.5 text-[11px] leading-4 tabular-nums text-[var(--ed-muted)]">
                    {ops.length} {isEn ? (ops.length > 1 ? "changes" : "change") : ops.length > 1 ? "modifications" : "modification"}
                  </span>
                ) : null}
              </div>
            </div>

            {cues.length > 0 ? (
              <div className="space-y-2 border-b border-[var(--ed-line)] px-3 py-3">
                <p className="text-xs font-medium text-[var(--ed-text)]">
                  {isEn ? "Correct the words before applying" : "Corriger les mots avant d’appliquer"}
                </p>
                {cues.map((cue, index) => (
                  <label key={cue.clipId} className="block space-y-1">
                    <span className="block text-[11px] leading-4 text-[var(--ed-faint)]">
                      {isEn ? `Cue ${index + 1}` : `Bloc ${index + 1}`}
                    </span>
                    <input
                      type="text"
                      value={cue.text}
                      maxLength={400}
                      onChange={(event) => editAiCue(cue.clipId, event.target.value)}
                      title={isEn ? "Edit this subtitle cue in the preview" : "Modifier ce sous-titre dans l’aperçu"}
                      className="h-9 w-full rounded-lg border border-[var(--ed-line)] bg-[var(--ed-bg)] px-2.5 text-[13px] text-[var(--ed-text)] outline-none transition-colors duration-200 ease-out focus-visible:border-[var(--ed-line-strong)]"
                    />
                  </label>
                ))}
              </div>
            ) : null}

            {ops.length > 0 ? (
              <ul className="zy-ed-scroll max-h-56 divide-y divide-[var(--ed-line)] overflow-y-auto px-3">
                {ops.map((op) => (
                  <li key={op.id} className="py-2">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 break-words text-xs font-medium leading-4 text-[var(--ed-text)]">{op.label}</p>
                      {op.detail ? (
                        <span className="shrink-0 text-[11px] leading-4 tabular-nums text-[var(--ed-faint)]">{op.detail}</span>
                      ) : null}
                    </div>
                    <p className="mt-1 break-words text-xs leading-4 text-[var(--ed-muted)]">
                      <span className="text-[var(--ed-faint)] line-through decoration-white/25">{op.before}</span>
                      <span className="px-1 text-[var(--ed-faint)]" aria-hidden="true">
                        →
                      </span>
                      <span className="text-[var(--ed-text)]">{op.after}</span>
                    </p>
                  </li>
                ))}
              </ul>
            ) : null}

            {aiProposal.note ? (
              <p className="border-t border-[var(--ed-line)] px-3 py-2 text-xs leading-5 text-[var(--ed-muted)]">
                {aiProposal.note}
              </p>
            ) : null}
            {aiProposal.hint ? (
              <p className="border-t border-[var(--ed-line)] bg-[#f0b45a]/[0.07] px-3 py-2 text-xs leading-5 text-[#f3c57c]">
                {aiProposal.hint}
              </p>
            ) : null}

            <div className="flex items-center gap-1.5 border-t border-[var(--ed-line)] bg-black/10 p-2.5">
              <button
                type="button"
                onClick={applyAi}
                disabled={!aiProposal.nextDoc}
                title={
                  aiProposal.nextDoc
                    ? isEn
                      ? "Apply this proposal to the timeline (undoable)"
                      : "Appliquer cette proposition à la timeline (annulable)"
                    : isEn
                      ? "Nothing to apply: adjust the command"
                      : "Rien à appliquer : ajuste la commande"
                }
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--ed-accent)] px-3 text-[13px] font-semibold text-[var(--ed-accent-ink)] transition-colors duration-200 ease-out hover:bg-[var(--ed-accent-strong)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-[var(--ed-accent)]"
              >
                <Check size={15} aria-hidden="true" />
                {credits > 0 ? (isEn ? `Apply · ${credits} credits` : `Appliquer · ${credits} crédits`) : isEn ? "Apply" : "Appliquer"}
              </button>
              <button
                type="button"
                onClick={cancelAi}
                title={isEn ? "Discard the proposal (Esc)" : "Abandonner la proposition (Échap)"}
                className="inline-flex h-9 items-center justify-center rounded-lg border border-[var(--ed-line-strong)] px-3 text-[13px] text-[var(--ed-text)] transition-colors duration-200 ease-out hover:bg-white/[0.06]"
              >
                {isEn ? "Cancel" : "Annuler"}
              </button>
            </div>
          </section>
        ) : (
          <section className="rounded-xl border border-dashed border-[var(--ed-line-strong)] px-3 py-3">
            <p className="text-[13px] font-medium text-[var(--ed-text)]">
              {isEn ? "Preview before every change" : "Un aperçu avant chaque modification"}
            </p>
            <ul className="mt-2 space-y-1.5 text-xs leading-5 text-[var(--ed-muted)]">
              <li>
                {isEn
                  ? "• Commands only touch the selected clip or the Subtitles track."
                  : "• Les commandes ne touchent que le plan sélectionné ou la piste Sous-titres."}
              </li>
              <li>
                {isEn
                  ? "• Proposed changes appear on the timeline before you apply them."
                  : "• Les modifications proposées s’affichent sur la timeline avant d’appliquer."}
              </li>
              <li>
                {isEn
                  ? "• Nothing is applied, and no credit is spent, without your click."
                  : "• Rien n’est appliqué, et aucun crédit n’est dépensé, sans ton clic."}
              </li>
            </ul>
          </section>
        )}

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--ed-faint)]">
            {isEn ? "Try a command" : "Essayer une commande"}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {examples.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => proposeAi(example)}
                title={
                  isEn
                    ? `Preview the proposal for: ${example}`
                    : `Prévisualiser la proposition pour : ${example}`
                }
                className="max-w-full truncate rounded-lg border border-[var(--ed-line)] bg-[var(--ed-bg)]/50 px-2 py-1 text-left text-xs leading-5 text-[var(--ed-text)] transition-colors duration-200 ease-out hover:border-[var(--ed-line-strong)] hover:bg-white/[0.05]"
              >
                {example}
              </button>
            ))}
          </div>
          <p className="text-xs leading-5 text-[var(--ed-faint)]">
            {isEn
              ? "Selection commands need a clip selected on the timeline first."
              : "Les commandes de sélection demandent d’abord de sélectionner un plan sur la timeline."}
          </p>
        </div>

        <section className="rounded-xl border border-[var(--ed-line)] bg-[var(--ed-bg)]/40 px-3 py-2.5">
          <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--ed-faint)]">
            {isEn ? "Project context sent with each command" : "Contexte du projet transmis à chaque commande"}
          </p>
          <dl className="mt-2 space-y-1.5 text-xs leading-5">
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-[var(--ed-faint)]">{isEn ? "Tone" : "Ton"}</dt>
              <dd className="min-w-0 flex-1 break-words text-[var(--ed-muted)]">
                {doc.context.tone.trim() || <span className="italic text-[var(--ed-faint)]">{isEn ? "Not set" : "Non défini"}</span>}
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-[var(--ed-faint)]">{isEn ? "Brand" : "Marque"}</dt>
              <dd className="min-w-0 flex-1 break-words text-[var(--ed-muted)]">
                {doc.context.brandRules.trim() || <span className="italic text-[var(--ed-faint)]">{isEn ? "No rule" : "Aucune règle"}</span>}
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-[var(--ed-faint)]">{isEn ? "Editing" : "Montage"}</dt>
              <dd className="min-w-0 flex-1 break-words text-[var(--ed-muted)]">
                {doc.context.constraints.trim() || (
                  <span className="italic text-[var(--ed-faint)]">{isEn ? "No constraint" : "Aucune contrainte"}</span>
                )}
              </dd>
            </div>
          </dl>
          <p className="mt-2 text-[11px] leading-4 text-[var(--ed-faint)]">
            {isEn ? "Edit it in Inspector → Project context." : "Modifiable dans Réglages → Contexte du projet."}
          </p>
        </section>
      </div>

      <form
        className="shrink-0 space-y-1.5 border-t border-[var(--ed-line)] bg-[var(--ed-panel)] p-2.5"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <label htmlFor="ed-ai-command" className="block text-xs font-medium text-[var(--ed-muted)]">
          {isEn ? "Edit command" : "Commande de montage"}
        </label>
        <textarea
          id="ed-ai-command"
          value={aiInput}
          rows={2}
          maxLength={300}
          onChange={(event) => setAiInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              submit();
            }
          }}
          placeholder={
            isEn
              ? "E.g. Create subtitles, Move clip to 00:04, Add a title at 00:02…"
              : "Ex. : Créer les sous-titres, Déplacer le plan à 00:04, Ajouter un titre à 00:02…"
          }
          title={isEn ? "Describe one simple edit. Enter previews it; Shift+Enter adds a line." : "Décris une modification simple. Entrée l’affiche en aperçu ; Maj+Entrée passe à la ligne."}
          className="block w-full resize-none rounded-lg border border-[var(--ed-line)] bg-[var(--ed-bg)] px-2.5 py-2 text-[13px] leading-5 text-[var(--ed-text)] outline-none transition-colors duration-200 ease-out placeholder:text-[var(--ed-faint)] focus-visible:border-[var(--ed-line-strong)]"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] leading-4 text-[var(--ed-faint)]">
            {isEn ? "Enter = preview · free" : "Entrée = aperçu · gratuit"}
          </span>
          <button
            type="submit"
            disabled={!aiInput.trim()}
            title={isEn ? "Preview the proposed changes (nothing is applied yet)" : "Prévisualiser les modifications proposées (rien n’est encore appliqué)"}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--ed-line-strong)] bg-white/[0.08] px-3 text-[13px] font-medium text-[var(--ed-text)] transition-colors duration-200 ease-out hover:bg-white/[0.13] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white/[0.08]"
          >
            <ArrowUp size={14} aria-hidden="true" />
            {isEn ? "Propose" : "Proposer"}
          </button>
        </div>
      </form>
    </aside>
  );
}
