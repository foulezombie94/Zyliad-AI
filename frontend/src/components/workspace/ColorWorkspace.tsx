"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { useWorkspaceProjectId } from "@/components/workspace/WorkspaceProjectContext";
import { api, mediaUrl } from "@/lib/api";
import type { Generation, Project } from "@/lib/types";

const COPY = {
  fr: {
    kicker: "Zyliad",
    title: "Couleur",
    subtitle: "Correction de base appliquée en filtres CSS sur l’aperçu.",
    loading: "Chargement de l’aperçu…",
    error: "Impossible de charger le projet.",
    signIn: "Connectez-vous pour corriger la couleur.",
    noProject: "Aucun film prêt. Générez un projet, puis revenez ici.",
    reset: "Réinitialiser",
    openEditor: "Ouvrir l’éditeur",
    project: "Projet",
    brightness: "Luminosité",
    contrast: "Contraste",
    exposure: "Exposition",
    temperature: "Température",
    tint: "Teinte",
  },
  en: {
    kicker: "Zyliad",
    title: "Color",
    subtitle: "Basic correction applied as CSS filters on the preview.",
    loading: "Loading preview…",
    error: "Couldn’t load the project.",
    signIn: "Sign in to grade color.",
    noProject: "No ready film yet. Generate a project, then come back.",
    reset: "Reset",
    openEditor: "Open editor",
    project: "Project",
    brightness: "Brightness",
    contrast: "Contrast",
    exposure: "Exposure",
    temperature: "Temperature",
    tint: "Tint",
  },
} as const;

type Grade = {
  brightness: number;
  contrast: number;
  exposure: number;
  temperature: number;
  tint: number;
};

const DEFAULT_GRADE: Grade = {
  brightness: 0,
  contrast: 1,
  exposure: 0,
  temperature: 0,
  tint: 0,
};

function gradeFilter(grade: Grade) {
  const exposureGain = 2 ** grade.exposure;
  const brightness = Math.max(0, (1 + grade.brightness) * exposureGain);
  const sepia = Math.max(0, grade.temperature) / 180;
  const hue = grade.temperature * -0.18 + grade.tint * 0.28;
  const saturate = 1 + Math.abs(grade.temperature) / 350 + Math.abs(grade.tint) / 500;
  return `brightness(${brightness}) contrast(${grade.contrast}) sepia(${sepia}) hue-rotate(${hue}deg) saturate(${saturate})`;
}

function ColorCanvas() {
  const search = useSearchParams();
  const { locale } = useLanguage();
  const copy = COPY[locale === "en" ? "en" : "fr"];
  const requested = useWorkspaceProjectId() ?? search.get("project");
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string | null>(requested);
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [grade, setGrade] = useState<Grade>(DEFAULT_GRADE);

  const selected = projects.find((project) => project.id === projectId) ?? projects.find((project) => project.status === "ready") ?? projects[0] ?? null;
  const filter = useMemo(() => gradeFilter(grade), [grade]);

  const load = useCallback(() => {
    api<Project[]>("/v1/projects")
      .then((list) => {
        const next = Array.isArray(list) ? list : [];
        setProjects(next);
        setProjectId((current) => current ?? requested ?? next.find((item) => item.status === "ready")?.id ?? next[0]?.id ?? null);
        setLoadError(null);
        setStatus("ready");
      })
      .catch((err: Error & { status?: number }) => {
        setLoadError(err.status === 401 ? copy.signIn : copy.error);
        setStatus("error");
      });
  }, [copy.error, copy.signIn, requested]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    if (!selected) {
      void Promise.resolve().then(() => {
        if (!cancelled) setVideoSrc(null);
      });
      return () => {
        cancelled = true;
      };
    }
    void api<Generation[]>(`/v1/projects/${selected.id}/generations`)
      .then(async (generations) => {
        const ready = generations.find((item) => item.status === "completed" && item.output_asset_id);
        if (!ready?.output_asset_id) {
          if (!cancelled) setVideoSrc(null);
          return;
        }
        const url = await mediaUrl(ready.output_asset_id);
        if (!cancelled) setVideoSrc(url);
      })
      .catch(() => {
        if (!cancelled) setVideoSrc(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selected]);

  const sliders: Array<{ key: keyof Grade; label: string; min: number; max: number; step: number }> = [
    { key: "brightness", label: copy.brightness, min: -0.6, max: 0.6, step: 0.01 },
    { key: "contrast", label: copy.contrast, min: 0.4, max: 1.8, step: 0.01 },
    { key: "exposure", label: copy.exposure, min: -1.5, max: 1.5, step: 0.01 },
    { key: "temperature", label: copy.temperature, min: -100, max: 100, step: 1 },
    { key: "tint", label: copy.tint, min: -100, max: 100, step: 1 },
  ];

  return (
    <div className="min-h-full bg-[#141414] text-white">
      <div className="mx-auto flex w-full max-w-[1080px] flex-col gap-6 px-5 py-8 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium tracking-[0.16em] text-[#d1fe17] uppercase">{copy.kicker}</p>
            <h1 className="mt-2 text-[28px] leading-8 font-semibold tracking-[-0.03em]">{copy.title}</h1>
            <p className="mt-2 max-w-2xl text-[14px] leading-5 text-[#9a9a9a]">{copy.subtitle}</p>
          </div>
          {selected ? (
            <Link
              href={`/studio/edit?project=${encodeURIComponent(selected.id)}`}
              className="inline-flex h-10 items-center rounded-xl border border-white/[0.1] px-3.5 text-[13px]"
            >
              {copy.openEditor}
            </Link>
          ) : null}
        </div>

        {status === "loading" ? <p className="text-[14px] text-[#9a9a9a]">{copy.loading}</p> : null}
        {status === "error" ? <p className="text-[14px] text-[#9a9a9a]">{loadError ?? copy.error}</p> : null}

        {status === "ready" ? (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-black">
              {videoSrc ? (
                <video
                  src={videoSrc}
                  controls
                  playsInline
                  className="aspect-video w-full bg-black object-contain"
                  style={{ filter }}
                />
              ) : (
                <div className="grid aspect-video place-items-center px-6 text-center text-[13px] text-[#8a8a8a]">
                  {copy.noProject}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#1b1b1b] p-4">
              {projects.length > 0 ? (
                <label className="mb-4 flex flex-col gap-1 text-[12px] text-[#9a9a9a]">
                  {copy.project}
                  <select
                    value={selected?.id ?? ""}
                    onChange={(event) => setProjectId(event.target.value)}
                    className="h-10 rounded-lg border border-white/[0.1] bg-[#141414] px-3 text-[13px] text-white"
                  >
                    {projects.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.title}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              <div className="space-y-4">
                {sliders.map((slider) => (
                  <label key={slider.key} className="block text-[12px] text-[#cfcfcf]">
                    <span className="flex items-center justify-between">
                      {slider.label}
                      <span className="text-[#8a8a8a]">{grade[slider.key].toFixed(slider.step < 1 ? 2 : 0)}</span>
                    </span>
                    <input
                      type="range"
                      min={slider.min}
                      max={slider.max}
                      step={slider.step}
                      value={grade[slider.key]}
                      aria-valuetext={`${slider.label} ${grade[slider.key]}`}
                      onChange={(event) =>
                        setGrade((current) => ({ ...current, [slider.key]: Number(event.target.value) }))
                      }
                      className="mt-2 w-full accent-[#d1fe17]"
                    />
                  </label>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setGrade(DEFAULT_GRADE)}
                className="mt-5 h-9 w-full rounded-lg border border-white/[0.1] text-[12px]"
              >
                {copy.reset}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function ColorWorkspace() {
  return (
    <Suspense fallback={<div className="min-h-full bg-[#141414]" />}>
      <ColorCanvas />
    </Suspense>
  );
}
