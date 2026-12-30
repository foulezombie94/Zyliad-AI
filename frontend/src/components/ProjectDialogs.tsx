"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import type { Project } from "@/lib/types";

type DialogCopy = {
  cancel: string;
  createTitle: string;
  createHint: string;
  nameLabel: string;
  namePlaceholder: string;
  create: string;
  creating: string;
  renameTitle: string;
  rename: string;
  renaming: string;
  deleteTitle: string;
  deleteHint: string;
  deleteAction: string;
  deleting: string;
};

export const PROJECT_DIALOG_COPY = {
  fr: {
    cancel: "Annuler",
    createTitle: "Nouveau projet",
    createHint: "Un projet regroupe le brief, les générations et le montage.",
    nameLabel: "Nom du projet",
    namePlaceholder: "Train de nuit",
    create: "Créer",
    creating: "Création…",
    renameTitle: "Renommer le projet",
    rename: "Renommer",
    renaming: "Enregistrement…",
    deleteTitle: "Supprimer ce projet ?",
    deleteHint: "Le projet et ses générations seront supprimés. Cette action est définitive.",
    deleteAction: "Supprimer",
    deleting: "Suppression…",
  },
  en: {
    cancel: "Cancel",
    createTitle: "New project",
    createHint: "A project holds the brief, generations, and edit.",
    nameLabel: "Project name",
    namePlaceholder: "Night train",
    create: "Create",
    creating: "Creating…",
    renameTitle: "Rename project",
    rename: "Rename",
    renaming: "Saving…",
    deleteTitle: "Delete this project?",
    deleteHint: "The project and its generations will be deleted. This cannot be undone.",
    deleteAction: "Delete",
    deleting: "Deleting…",
  },
} as const;

function useModalDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (open && !node.open) node.showModal();
    if (!open && node.open) node.close();
  }, [open]);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const handleClose = () => onClose();
    node.addEventListener("close", handleClose);
    return () => node.removeEventListener("close", handleClose);
  }, [onClose]);

  return ref;
}

export function CreateProjectDialog({
  open,
  copy,
  onClose,
  onCreated,
}: {
  open: boolean;
  copy: DialogCopy;
  onClose: () => void;
  onCreated: (project: Project) => void;
}) {
  const titleId = useId();
  const ref = useModalDialog(open, onClose);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName("");
    setError(null);
    setBusy(false);
  }, [open]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const title = name.trim();
    if (!title || busy) return;
    setBusy(true);
    setError(null);
    try {
      const project = await api<Project>("/v1/projects", {
        method: "POST",
        body: JSON.stringify({
          title,
          prompt: `Projet vidéo : ${title}`,
          format: "horizontal",
          duration_seconds: 30,
        }),
      });
      onCreated(project);
      onClose();
    } catch (err) {
      const status = err instanceof Error ? (err as Error & { status?: number }).status : undefined;
      setError(status === 401 ? "Connectez-vous pour créer un projet." : err instanceof Error ? err.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} className="zy-project-dialog" aria-labelledby={titleId}>
      <form onSubmit={submit}>
        <h2 id={titleId}>{copy.createTitle}</h2>
        <p>{copy.createHint}</p>
        <label>
          {copy.nameLabel}
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={copy.namePlaceholder}
            maxLength={80}
            autoFocus
            required
          />
        </label>
        {error ? <p className="zy-project-dialog-error">{error}</p> : null}
        <div className="zy-project-dialog-actions">
          <button type="button" onClick={onClose}>
            {copy.cancel}
          </button>
          <button type="submit" disabled={!name.trim() || busy} data-primary="true">
            {busy ? copy.creating : copy.create}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function RenameProjectDialog({
  project,
  copy,
  onClose,
  onRenamed,
}: {
  project: Project | null;
  copy: DialogCopy;
  onClose: () => void;
  onRenamed: (project: Project) => void;
}) {
  const titleId = useId();
  const ref = useModalDialog(Boolean(project), onClose);
  const [name, setName] = useState(project?.title ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setName(project?.title ?? "");
    setError(null);
    setBusy(false);
  }, [project]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!project) return;
    const title = name.trim();
    if (!title || busy) return;
    setBusy(true);
    setError(null);
    try {
      const next = await api<Project>(`/v1/projects/${project.id}`, {
        method: "PATCH",
        body: JSON.stringify({ title }),
      });
      onRenamed(next);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} className="zy-project-dialog" aria-labelledby={titleId}>
      <form onSubmit={submit}>
        <h2 id={titleId}>{copy.renameTitle}</h2>
        <label>
          {copy.nameLabel}
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            autoFocus
            required
          />
        </label>
        {error ? <p className="zy-project-dialog-error">{error}</p> : null}
        <div className="zy-project-dialog-actions">
          <button type="button" onClick={onClose}>
            {copy.cancel}
          </button>
          <button type="submit" disabled={!name.trim() || busy} data-primary="true">
            {busy ? copy.renaming : copy.rename}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function DeleteProjectDialog({
  project,
  copy,
  onClose,
  onDeleted,
}: {
  project: Project | null;
  copy: DialogCopy;
  onClose: () => void;
  onDeleted: (projectId: string) => void;
}) {
  const titleId = useId();
  const ref = useModalDialog(Boolean(project), onClose);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setBusy(false);
  }, [project]);

  async function confirm() {
    if (!project || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/v1/projects/${project.id}`, { method: "DELETE" });
      onDeleted(project.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} className="zy-project-dialog" aria-labelledby={titleId}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
        }}
      >
        <h2 id={titleId}>{copy.deleteTitle}</h2>
        <p>
          {project ? `${project.title}. ` : ""}
          {copy.deleteHint}
        </p>
        {error ? <p className="zy-project-dialog-error">{error}</p> : null}
        <div className="zy-project-dialog-actions">
          <button type="button" onClick={onClose} autoFocus>
            {copy.cancel}
          </button>
          <button type="button" onClick={() => void confirm()} disabled={busy} data-danger="true">
            {busy ? copy.deleting : copy.deleteAction}
          </button>
        </div>
      </form>
    </dialog>
  );
}
