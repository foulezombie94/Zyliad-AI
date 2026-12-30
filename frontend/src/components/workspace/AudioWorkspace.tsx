"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { useWorkspaceProjectId } from "@/components/workspace/WorkspaceProjectContext";
import { api } from "@/lib/api";
import { assetPlaybackUrl, editorSignedUrl, editorUploadPaths } from "@/lib/editor/api";
import { sanitizeLoadedDoc, storageKey } from "@/lib/editor/document";
import { currentUserId } from "@/lib/sessionUser";
import type { EditorDoc, MediaAsset } from "@/lib/editor/types";
import type { Generation, Project } from "@/lib/types";

const COPY = {
  fr: {
    kicker: "Zyliad",
    title: "Audio",
    subtitle: "Mixez A1 (voix) et A2 (musique) avec faders, mute et solo.",
    loading: "Chargement du mixeur…",
    error: "Impossible de charger le mixeur.",
    signIn: "Connectez-vous pour mixer l’audio.",
    play: "Lecture",
    pause: "Pause",
    mute: "Mute",
    solo: "Solo",
    master: "Master",
    openEditor: "Ouvrir l’éditeur",
    noProject: "Aucun projet. Créez un film, puis revenez mixer.",
    previewTone: "Aperçu de gain local (pas de piste audio enregistrée).",
    project: "Projet",
  },
  en: {
    kicker: "Zyliad",
    title: "Audio",
    subtitle: "Mix A1 (voice) and A2 (music) with faders, mute, and solo.",
    loading: "Loading mixer…",
    error: "Couldn’t load the mixer.",
    signIn: "Sign in to mix audio.",
    play: "Play",
    pause: "Pause",
    mute: "Mute",
    solo: "Solo",
    master: "Master",
    openEditor: "Open editor",
    noProject: "No project yet. Create a film, then come back to mix.",
    previewTone: "Local gain preview (no saved audio clip).",
    project: "Project",
  },
} as const;

type StripId = "A1" | "A2";

type StripState = {
  gain: number;
  muted: boolean;
  solo: boolean;
};

const DEFAULT_STRIPS: Record<StripId, StripState> = {
  A1: { gain: 0.85, muted: false, solo: false },
  A2: { gain: 0.7, muted: false, solo: false },
};

async function restoreAssetUrl(asset: MediaAsset) {
  try {
    if (asset.assetId) return await assetPlaybackUrl(asset.assetId);
    if (asset.uploadId) {
      const paths = editorUploadPaths(asset.uploadId);
      return await editorSignedUrl(paths.url, paths.file);
    }
  } catch {
    return "";
  }
  return asset.url || "";
}

async function loadDoc(project: Project): Promise<EditorDoc | null> {
  try {
    const userId = await currentUserId();
    const localRaw = userId ? window.localStorage.getItem(storageKey(userId, project.id)) : null;
    if (localRaw) return sanitizeLoadedDoc(JSON.parse(localRaw) as EditorDoc);
  } catch {
    // Local draft is optional.
  }
  try {
    const remote = await api<EditorDoc>(`/v1/editor/docs/${project.id}`);
    if (remote?.tracks) return sanitizeLoadedDoc(remote);
  } catch {
    // Remote timeline is optional.
  }
  return null;
}

function firstTrackUrl(doc: EditorDoc | null, kind: "voice" | "music") {
  if (!doc) return "";
  const track = doc.tracks.find((item) => item.kind === kind);
  const clip = track?.clips.find((item) => item.assetId);
  if (!clip?.assetId) return "";
  return doc.assets.find((asset) => asset.id === clip.assetId)?.url ?? "";
}

function effectiveGain(strip: StripState, anySolo: boolean, master: number) {
  if (strip.muted) return 0;
  if (anySolo && !strip.solo) return 0;
  return Math.max(0, Math.min(1, strip.gain * master));
}

function AudioCanvas() {
  const search = useSearchParams();
  const { locale } = useLanguage();
  const copy = COPY[locale === "en" ? "en" : "fr"];
  const requested = useWorkspaceProjectId() ?? search.get("project");
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string | null>(requested);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [a1Src, setA1Src] = useState("");
  const [a2Src, setA2Src] = useState("");
  const [strips, setStrips] = useState(DEFAULT_STRIPS);
  const [master, setMaster] = useState(1);
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const a1Ref = useRef<HTMLAudioElement | null>(null);
  const a2Ref = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<{ A1: OscillatorNode | null; A2: OscillatorNode | null }>({ A1: null, A2: null });
  const gainRef = useRef<{ A1: GainNode | null; A2: GainNode | null }>({ A1: null, A2: null });

  const selected = projects.find((project) => project.id === projectId) ?? projects[0] ?? null;
  const anySolo = strips.A1.solo || strips.A2.solo;
  const usingTone = !a1Src && !a2Src;

  const load = useCallback(() => {
    api<Project[]>("/v1/projects")
      .then((list) => {
        const next = Array.isArray(list) ? list : [];
        setProjects(next);
        setProjectId((current) => current ?? requested ?? next[0]?.id ?? null);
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
    void (async () => {
      if (!selected) {
        if (!cancelled) {
          setVideoSrc(null);
          setA1Src("");
          setA2Src("");
        }
        return;
      }
      const doc = await loadDoc(selected);
      if (doc) {
        const assets = await Promise.all(
          doc.assets.map(async (asset) => ({ ...asset, url: await restoreAssetUrl(asset) })),
        );
        const restored = { ...doc, assets };
        if (!cancelled) {
          setA1Src(firstTrackUrl(restored, "voice"));
          setA2Src(firstTrackUrl(restored, "music"));
        }
      } else if (!cancelled) {
        setA1Src("");
        setA2Src("");
      }
      try {
        const generations = await api<Generation[]>(`/v1/projects/${selected.id}/generations`);
        const ready = generations.find((item) => item.status === "completed" && item.output_asset_id);
        if (ready?.output_asset_id) {
          const url = await assetPlaybackUrl(ready.output_asset_id);
          if (!cancelled) setVideoSrc(url);
        } else if (!cancelled) {
          setVideoSrc(null);
        }
      } catch {
        if (!cancelled) setVideoSrc(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selected]);

  const applyVolumes = useCallback(() => {
    const a1 = effectiveGain(strips.A1, anySolo, master);
    const a2 = effectiveGain(strips.A2, anySolo, master);
    if (a1Ref.current) a1Ref.current.volume = a1;
    if (a2Ref.current) a2Ref.current.volume = a2;
    if (videoRef.current) videoRef.current.volume = usingTone ? Math.max(a1, a2) : 0;
    if (gainRef.current.A1) gainRef.current.A1.gain.value = a1 * 0.08;
    if (gainRef.current.A2) gainRef.current.A2.gain.value = a2 * 0.06;
  }, [anySolo, master, strips, usingTone]);

  useEffect(() => {
    applyVolumes();
  }, [applyVolumes]);

  function stopTones() {
    for (const id of ["A1", "A2"] as const) {
      try {
        oscRef.current[id]?.stop();
      } catch {
        // Oscillator may already be stopped.
      }
      oscRef.current[id] = null;
      gainRef.current[id] = null;
    }
  }

  async function startTones() {
    const ctx = audioCtxRef.current ?? new AudioContext();
    audioCtxRef.current = ctx;
    if (ctx.state === "suspended") await ctx.resume();
    stopTones();
    (["A1", "A2"] as const).forEach((id, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = index === 0 ? "sine" : "triangle";
      osc.frequency.value = index === 0 ? 440 : 220;
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      oscRef.current[id] = osc;
      gainRef.current[id] = gain;
    });
    applyVolumes();
  }

  async function togglePlay() {
    if (playing) {
      videoRef.current?.pause();
      a1Ref.current?.pause();
      a2Ref.current?.pause();
      stopTones();
      setPlaying(false);
      return;
    }
    try {
      if (videoRef.current && videoSrc) await videoRef.current.play();
      if (a1Ref.current && a1Src) await a1Ref.current.play();
      if (a2Ref.current && a2Src) await a2Ref.current.play();
      if (usingTone) await startTones();
      setPlaying(true);
    } catch {
      setPlaying(false);
    }
  }

  useEffect(() => {
    return () => {
      stopTones();
      void audioCtxRef.current?.close();
    };
  }, []);

  const stripMeta = useMemo(
    () =>
      [
        { id: "A1" as const, label: "A1", hint: locale === "en" ? "Voice" : "Voix" },
        { id: "A2" as const, label: "A2", hint: locale === "en" ? "Music" : "Musique" },
      ] as const,
    [locale],
  );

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
        {status === "ready" && !selected ? <p className="text-[14px] text-[#9a9a9a]">{copy.noProject}</p> : null}

        {status === "ready" && selected ? (
          <>
            <label className="flex max-w-sm flex-col gap-1 text-[12px] text-[#9a9a9a]">
              {copy.project}
              <select
                value={selected.id}
                onChange={(event) => setProjectId(event.target.value)}
                className="h-10 rounded-lg border border-white/[0.1] bg-[#1b1b1b] px-3 text-[13px] text-white"
              >
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.title}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
              <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-black">
                {videoSrc ? (
                  <video
                    ref={videoRef}
                    src={videoSrc}
                    className="aspect-video w-full bg-black object-contain"
                    playsInline
                    onEnded={() => setPlaying(false)}
                  />
                ) : (
                  <div className="grid aspect-video place-items-center text-[13px] text-[#8a8a8a]">{selected.title}</div>
                )}
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#1b1b1b] p-4">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => void togglePlay()}
                    className="h-9 rounded-lg bg-[#d1fe17] px-3 text-[12px] font-medium text-[#1a1a1a]"
                  >
                    {playing ? copy.pause : copy.play}
                  </button>
                  <label className="flex items-center gap-2 text-[12px] text-[#9a9a9a]">
                    {copy.master}
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={master}
                      aria-valuetext={`${Math.round(master * 100)}%`}
                      onChange={(event) => setMaster(Number(event.target.value))}
                      className="w-24 accent-[#d1fe17]"
                    />
                  </label>
                </div>

                {usingTone ? <p className="mt-3 text-[12px] text-[#8a8a8a]">{copy.previewTone}</p> : null}

                <div className="mt-4 grid grid-cols-2 gap-3">
                  {stripMeta.map((strip) => {
                    const state = strips[strip.id];
                    return (
                      <fieldset key={strip.id} className="rounded-xl bg-[#141414] p-3">
                        <legend className="px-1 text-[12px] font-medium">
                          {strip.label} · {strip.hint}
                        </legend>
                        <div className="mt-2 flex flex-col items-center gap-3">
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.01}
                            value={state.gain}
                            aria-label={`${strip.label} gain`}
                            aria-valuetext={`${Math.round(state.gain * 100)}%`}
                            onChange={(event) =>
                              setStrips((current) => ({
                                ...current,
                                [strip.id]: { ...current[strip.id], gain: Number(event.target.value) },
                              }))
                            }
                            className="h-36 w-8 accent-[#d1fe17]"
                            style={{ writingMode: "vertical-lr", direction: "rtl" }}
                          />
                          <p className="text-[11px] text-[#8a8a8a]">{Math.round(state.gain * 100)}%</p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              aria-pressed={state.muted}
                              onClick={() =>
                                setStrips((current) => ({
                                  ...current,
                                  [strip.id]: { ...current[strip.id], muted: !current[strip.id].muted },
                                }))
                              }
                              className={`h-8 rounded-md px-2 text-[11px] ${state.muted ? "bg-white text-[#141414]" : "border border-white/[0.12]"}`}
                            >
                              {copy.mute}
                            </button>
                            <button
                              type="button"
                              aria-pressed={state.solo}
                              onClick={() =>
                                setStrips((current) => ({
                                  ...current,
                                  [strip.id]: { ...current[strip.id], solo: !current[strip.id].solo },
                                }))
                              }
                              className={`h-8 rounded-md px-2 text-[11px] ${state.solo ? "bg-[#d1fe17] text-[#1a1a1a]" : "border border-white/[0.12]"}`}
                            >
                              {copy.solo}
                            </button>
                          </div>
                        </div>
                      </fieldset>
                    );
                  })}
                </div>
              </div>
            </div>

            {a1Src ? <audio ref={a1Ref} src={a1Src} preload="metadata" /> : null}
            {a2Src ? <audio ref={a2Ref} src={a2Src} preload="metadata" /> : null}
          </>
        ) : null}
      </div>
    </div>
  );
}

export function AudioWorkspace() {
  return (
    <Suspense fallback={<div className="min-h-full bg-[#141414]" />}>
      <AudioCanvas />
    </Suspense>
  );
}
