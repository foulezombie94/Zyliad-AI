"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { api } from "@/lib/api";
import { apiWhenReady } from "@/lib/apiWhenReady";
import { assetPlaybackUrl, editorSignedUrl, editorUploadPaths, mediaDuration, revokeAuthorizedBlobUrls, uploadEditorFile } from "@/lib/editor/api";
import { proposeAiOps, updateProposalCue, type AiProposal } from "@/lib/editor/aiOps";
import { AUDIO_MAX_BYTES, defaultClip, emptyDoc, MAX_TRACKS, uid } from "@/lib/editor/defaults";
import { cloneDoc, persistableDoc, sanitizeLoadedDoc, storageKey } from "@/lib/editor/document";
import { buildExampleDoc } from "@/lib/editor/example";
import { toExportTimeline } from "@/lib/editor/exportPayload";
import { readLastProject, rememberLastProject, takeEditorHandoff, type EditorHandoffTool } from "@/lib/editor/handoff";
import { cssFilter, fadeOpacity } from "@/lib/editor/preview";
import { parseSrt, SRT_MAX_BYTES } from "@/lib/editor/srt";
import {
  audioClipsAt,
  clampClipStart,
  clipDuration,
  clipEnd,
  findAsset,
  findClip,
  snapTime,
  splitClip,
  subtitleAt,
  timelineDuration,
  visualAt,
} from "@/lib/editor/timeline";
import { waveformPeaks } from "@/lib/editor/waveform";
import type {
  AssetFilter,
  EditorDoc,
  ExportJob,
  HistoryEntry,
  MediaAsset,
  MobilePane,
  ProjectContext,
  SaveState,
  TimelineClip,
  Track,
  TrackKind,
  TransitionKind,
} from "@/lib/editor/types";
import { currentUserId } from "@/lib/sessionUser";
import type { Asset, Generation, Project } from "@/lib/types";

const KIND_ORDER: TrackKind[] = ["video", "image", "voice", "music", "subtitle"];
const KIND_LABEL_FR: Record<TrackKind, string> = {
  video: "Vidéo",
  image: "Images",
  voice: "Voix off",
  music: "Musique",
  subtitle: "Sous-titres",
};
const KIND_LABEL_EN: Record<TrackKind, string> = {
  video: "Video",
  image: "Images",
  voice: "Voiceover",
  music: "Music",
  subtitle: "Subtitles",
};
const HEIGHTS_KEY = "zyliad-editor-track-heights";
const ADVANCED_KEY = "zyliad-editor-advanced";
const EXPORT_ACTIVE = ["queued", "running", "cancel_requested"];

function trackAccepts(kind: TrackKind, asset: MediaAsset) {
  if (kind === "video") return asset.kind === "video";
  if (kind === "image") return asset.kind === "image";
  if (kind === "voice" || kind === "music") return asset.kind === "audio";
  return false;
}

function revokeBlobUrl(url?: string | null) {
  if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
}

function revokeDocBlobUrls(doc: EditorDoc) {
  for (const asset of doc.assets) revokeBlobUrl(asset.url);
}

function deriveTitle(prompt: string, isEn: boolean) {
  const clean = prompt.replace(/\s+/g, " ").trim();
  if (!clean) return isEn ? "Untitled edit" : "Montage sans titre";
  const short = clean.length > 46 ? `${clean.slice(0, 46).trimEnd()}…` : clean;
  return short.charAt(0).toUpperCase() + short.slice(1);
}

function trackKindLabel(kind: TrackKind, isEn: boolean) {
  return isEn ? KIND_LABEL_EN[kind] : KIND_LABEL_FR[kind];
}

export function useEditorWorkspace() {
  const { locale } = useLanguage();
  const isEn = locale === "en";
  const isEnRef = useRef(isEn);
  isEnRef.current = isEn;

  const [projects, setProjects] = useState<Project[]>([]);
  const [doc, setDoc] = useState<EditorDoc>(() => emptyDoc(false));
  const [past, setPast] = useState<HistoryEntry[]>([]);
  const [future, setFuture] = useState<HistoryEntry[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(1);
  const [mutedPreview, setMutedPreview] = useState(false);
  const [zoom, setZoom] = useState(56);
  const [magnet, setMagnet] = useState(true);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [error, setError] = useState<string | null>(null);
  const [mobilePane, setMobilePane] = useState<MobilePane>("preview");
  const [assetFilter, setAssetFilter] = useState<AssetFilter>("all");
  const [exportJob, setExportJob] = useState<ExportJob | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [waveforms, setWaveforms] = useState<Record<string, number[]>>({});
  const [previewScale, setPreviewScale] = useState<"fit" | "compact" | "large">("fit");
  const [advanced, setAdvancedState] = useState(false);
  const [trackHeights, setTrackHeightsState] = useState<Record<string, number>>({});
  const [aiOpen, setAiOpen] = useState(true);
  const [aiInput, setAiInput] = useState("");
  const [aiProposal, setAiProposal] = useState<AiProposal | null>(null);
  const [aiFirst, setAiFirst] = useState<{ prompt: string; reply: string; tools: EditorHandoffTool[] } | null>(null);
  const [toast, setToast] = useState<{ id: number; message: string; undoable: boolean } | null>(null);
  const [importing, setImporting] = useState(0);

  const videoRef = useRef<HTMLVideoElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const audioRefs = useRef<Record<string, HTMLAudioElement | null>>({});
  const timelineRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const audioFileRef = useRef<HTMLInputElement>(null);
  const srtRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{
    clipId: string;
    mode: "move" | "in" | "out";
    originX: number;
    start: number;
    inPoint: number;
    outPoint: number;
    label: string;
    before: EditorDoc;
    pushed: boolean;
    moved: boolean;
  } | null>(null);
  const liveEditRef = useRef<{ label: string; before: EditorDoc } | null>(null);
  const toastTimer = useRef<number | null>(null);
  const bootedRef = useRef(false);
  const docRef = useRef(doc);
  docRef.current = doc;
  const pastRef = useRef<HistoryEntry[]>(past);
  pastRef.current = past;
  const futureRef = useRef<HistoryEntry[]>(future);
  futureRef.current = future;
  const exportJobRef = useRef(exportJob);
  exportJobRef.current = exportJob;
  const downloadUrlRef = useRef(downloadUrl);
  downloadUrlRef.current = downloadUrl;

  const duration = timelineDuration(doc);
  /** Document shown in the monitor and timeline: the AI proposal previews without being applied. */
  const previewDoc = aiProposal?.nextDoc ?? doc;
  const previewDuration = timelineDuration(previewDoc);
  const selected = findClip(doc, selectedClipId);
  const visual = visualAt(previewDoc, playhead);
  const subtitle = subtitleAt(previewDoc, playhead);
  const activeAudio = audioClipsAt(doc, playhead);

  const notify = useCallback((message: string, undoable = false) => {
    setToast({ id: Date.now(), message, undoable });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast(null);
  }, []);

  // ---------------------------------------------------------------- history
  const pushHistory = useCallback((entry: HistoryEntry) => {
    const nextPast = [...pastRef.current.slice(-49), entry];
    pastRef.current = nextPast;
    setPast(nextPast);
    futureRef.current = [];
    setFuture([]);
  }, []);

  const commit = useCallback(
    (next: EditorDoc | ((current: EditorDoc) => EditorDoc), record = true, label = "Modification") => {
      const current = docRef.current;
      const resolved = typeof next === "function" ? next(current) : next;
      if (resolved === current) return;
      if (record) {
        pushHistory({ label, doc: cloneDoc(current), at: Date.now() });
      }
      docRef.current = resolved;
      setDoc(resolved);
      setSaveState("dirty");
    },
    [pushHistory],
  );

  const undo = useCallback(() => {
    const pastItems = pastRef.current;
    if (!pastItems.length) return;
    const entry = pastItems[pastItems.length - 1];
    const nextPast = pastItems.slice(0, -1);
    const nextFuture = [{ label: entry.label, doc: cloneDoc(docRef.current), at: Date.now() }, ...futureRef.current].slice(0, 50);
    pastRef.current = nextPast;
    futureRef.current = nextFuture;
    docRef.current = entry.doc;
    setPast(nextPast);
    setFuture(nextFuture);
    setDoc(entry.doc);
    setSaveState("dirty");
  }, []);

  const redo = useCallback(() => {
    const futureItems = futureRef.current;
    if (!futureItems.length) return;
    const entry = futureItems[0];
    const nextFuture = futureItems.slice(1);
    const nextPast = [...pastRef.current, { label: entry.label, doc: cloneDoc(docRef.current), at: Date.now() }].slice(-50);
    futureRef.current = nextFuture;
    pastRef.current = nextPast;
    docRef.current = entry.doc;
    setFuture(nextFuture);
    setPast(nextPast);
    setDoc(entry.doc);
    setSaveState("dirty");
  }, []);

  /** Restore the state stored at `index` in the past stack (0 = oldest). */
  const jumpToHistory = useCallback((index: number) => {
    const pastItems = pastRef.current;
    const current = docRef.current;
    if (index < 0 || index >= pastItems.length) return;
    const steps = pastItems.length - index;
    const nextFuture: HistoryEntry[] = [];
    for (let step = 0; step < steps; step += 1) {
      const source = pastItems.length - 1 - step;
      const after = step === 0 ? cloneDoc(current) : pastItems[source + 1].doc;
      nextFuture.unshift({ label: pastItems[source].label, doc: after, at: pastItems[source].at });
    }
    const nextPast = pastItems.slice(0, index);
    const target = pastItems[index].doc;
    pastRef.current = nextPast;
    futureRef.current = nextFuture;
    docRef.current = target;
    setPast(nextPast);
    setFuture(nextFuture);
    setDoc(target);
    setSaveState("dirty");
  }, []);

  /** Live edits (sliders, typing) update the doc without a history entry until `endLiveEdit`. */
  const beginLiveEdit = useCallback((label: string) => {
    if (!liveEditRef.current) liveEditRef.current = { label, before: cloneDoc(docRef.current) };
  }, []);

  const endLiveEdit = useCallback(() => {
    const live = liveEditRef.current;
    liveEditRef.current = null;
    if (!live) return;
    if (JSON.stringify(live.before) === JSON.stringify(docRef.current)) return;
    pushHistory({ label: live.label, doc: live.before, at: Date.now() });
    setSaveState("dirty");
  }, [pushHistory]);

  const resetHistory = useCallback(() => {
    pastRef.current = [];
    futureRef.current = [];
    liveEditRef.current = null;
    setPast([]);
    setFuture([]);
  }, []);

  // ------------------------------------------------------------ preferences
  useEffect(() => {
    let cancelled = false;
    // Read persisted preferences after mount so the server-rendered markup and
    // the first client render match (no hydration mismatch).
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        setAdvancedState(window.localStorage.getItem(ADVANCED_KEY) === "1");
        const raw = window.localStorage.getItem(HEIGHTS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, unknown> | null;
          if (parsed && typeof parsed === "object") {
            const clean: Record<string, number> = {};
            for (const [key, value] of Object.entries(parsed)) {
              if (typeof value === "number" && Number.isFinite(value)) clean[key] = Math.min(96, Math.max(30, value));
            }
            setTrackHeightsState(clean);
          }
        }
      } catch {
        undefined;
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const setAdvanced = useCallback((value: boolean) => {
    setAdvancedState(value);
    try {
      window.localStorage.setItem(ADVANCED_KEY, value ? "1" : "0");
    } catch {
      undefined;
    }
  }, []);

  const setTrackHeight = useCallback((trackId: string, height: number) => {
    const next = Math.min(96, Math.max(30, Math.round(height)));
    setTrackHeightsState((current) => {
      const updated = { ...current, [trackId]: next };
      try {
        window.localStorage.setItem(HEIGHTS_KEY, JSON.stringify(updated));
      } catch {
        undefined;
      }
      return updated;
    });
  }, []);

  // ------------------------------------------------------------------- boot
  const restoreUrls = useCallback(async (saved: EditorDoc) => {
    const assets = await Promise.all(
      saved.assets.map(async (asset) => {
        if (asset.assetId) return { ...asset, url: await assetPlaybackUrl(asset.assetId) };
        if (asset.uploadId) {
          const paths = editorUploadPaths(asset.uploadId);
          return { ...asset, url: await editorSignedUrl(paths.url, paths.file) };
        }
        return { ...asset, url: "" };
      }),
    );
    return { ...saved, assets };
  }, []);

  const replaceDoc = useCallback((next: EditorDoc) => {
    const previous = docRef.current;
    docRef.current = next;
    setDoc(next);
    if (previous !== next) revokeDocBlobUrls(previous);
  }, []);

  const resolveProjectDoc = useCallback(
    async (project: Project, en: boolean): Promise<EditorDoc> => {
      try {
        const userId = await currentUserId();
        const localRaw = userId ? window.localStorage.getItem(storageKey(userId, project.id)) : null;
        if (localRaw) {
          return await restoreUrls(sanitizeLoadedDoc(JSON.parse(localRaw) as EditorDoc));
        }
      } catch {
        undefined;
      }
      try {
        const remote = await api<EditorDoc>(`/v1/editor/docs/${project.id}`);
        if (remote?.tracks) return await restoreUrls(sanitizeLoadedDoc(remote));
      } catch {
        undefined;
      }
      const next = emptyDoc(en);
      next.title = project.title;
      next.projectId = project.id;
      next.ratio = project.format === "horizontal" ? "16:9" : project.format === "square" ? "1:1" : "9:16";
      try {
        const generations = await api<Generation[]>(`/v1/projects/${project.id}/generations`);
        const current = generations.find((item) => item.status === "completed") ?? generations[0] ?? null;
        next.generationId = current?.id ?? null;
        if (!current) return next;
        const assets = await api<Asset[]>(`/v1/generations/${current.id}/assets`);
        let cursor = 0;
        for (const shot of current.storyboard?.shots ?? []) {
          const video = assets.find((asset) => asset.kind === "video" && asset.shot_id === shot.id);
          if (!video) continue;
          const url = await assetPlaybackUrl(video.id);
          const media: MediaAsset = {
            id: uid("asset"),
            kind: "video",
            role: "media",
            name: `${en ? "Shot" : "Plan"} ${shot.index}`,
            url,
            duration: Math.max(0.4, shot.duration_seconds),
            mime: video.mime_type ?? "video/mp4",
            assetId: video.id,
          };
          next.assets.push(media);
          next.tracks = next.tracks.map((track) => {
            if (track.kind !== "video") return track;
            return {
              ...track,
              clips: [
                ...track.clips,
                defaultClip({
                  assetId: media.id,
                  start: cursor,
                  inPoint: 0,
                  outPoint: media.duration,
                  volume: 0,
                }),
              ],
            };
          });
          const voice = assets.find((asset) => asset.kind === "audio" && asset.shot_id === shot.id);
          if (voice) {
            const voiceUrl = await assetPlaybackUrl(voice.id);
            const voiceAsset: MediaAsset = {
              id: uid("asset"),
              kind: "audio",
              role: "voice",
              name: `${en ? "Voice" : "Voix"} ${shot.index}`,
              url: voiceUrl,
              duration: media.duration,
              mime: voice.mime_type ?? "audio/wav",
              assetId: voice.id,
            };
            next.assets.push(voiceAsset);
            next.tracks = next.tracks.map((track) =>
              track.kind === "voice"
                ? { ...track, clips: [...track.clips, defaultClip({ assetId: voiceAsset.id, start: cursor, outPoint: media.duration })] }
                : track,
            );
          }
          if (shot.dialogue.trim()) {
            next.tracks = next.tracks.map((track) =>
              track.kind === "subtitle"
                ? { ...track, clips: [...track.clips, defaultClip({ start: cursor, outPoint: media.duration, text: shot.dialogue })] }
                : track,
            );
          }
          cursor += media.duration;
        }
      } catch {
        undefined;
      }
      return next;
    },
    [restoreUrls],
  );

  const loadBlankDraft = useCallback(
    async (en: boolean): Promise<EditorDoc> => {
      try {
        const userId = await currentUserId();
        const raw = userId ? window.localStorage.getItem(storageKey(userId, null)) : null;
        if (raw) return await restoreUrls(sanitizeLoadedDoc(JSON.parse(raw) as EditorDoc));
      } catch {
        undefined;
      }
      return emptyDoc(en);
    },
    [restoreUrls],
  );

  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    void (async () => {
      const handoff = takeEditorHandoff();
      const params = new URLSearchParams(window.location.search);
      const wantsExample = params.get("example") === "1";
      const wantsBlank = params.get("blank") === "1";
      const projectParam = params.get("project");
      if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
      const en = isEnRef.current;
      let list: Project[] = [];
      try {
        const items = await apiWhenReady<Project[]>("/v1/projects");
        list = items.filter((project) => project.status === "ready");
      } catch {
        list = [];
      }
      setProjects(list);
      let nextDoc: EditorDoc | null = null;
      let bootProject: Project | null = null;
      let isExample = false;
      if (wantsExample) {
        nextDoc = await buildExampleDoc(en);
        isExample = true;
      } else if (wantsBlank) {
        nextDoc = emptyDoc(en);
        nextDoc.title = en ? "Untitled edit" : "Montage vierge";
      } else {
        if (projectParam) bootProject = list.find((project) => project.id === projectParam) ?? null;
        else if (handoff) bootProject = list[0] ?? null;
        else {
          const lastId = readLastProject();
          if (lastId) bootProject = list.find((project) => project.id === lastId) ?? null;
        }
        if (bootProject) {
          nextDoc = await resolveProjectDoc(bootProject, en);
        } else if (handoff) {
          nextDoc = emptyDoc(en);
          nextDoc.title = deriveTitle(handoff.prompt, en);
        } else {
          nextDoc = await loadBlankDraft(en);
        }
      }
      replaceDoc(nextDoc);
      resetHistory();
      setSaveState("saved");
      rememberLastProject(isExample ? null : bootProject?.id ?? null);
      if (handoff) {
        setAiFirst({ prompt: handoff.prompt, reply: handoff.reply, tools: handoff.tools });
        setAiOpen(true);
        setAiInput(handoff.prompt);
        setAiProposal(
          proposeAiOps(nextDoc, handoff.prompt, {
            isEn: en,
            selectedClipId: null,
            playhead: 0,
            peaks: {},
          }),
        );
        if (handoff.image?.base64) {
          const raw = handoff.image.base64.includes(",")
            ? handoff.image.base64.slice(handoff.image.base64.indexOf(",") + 1)
            : handoff.image.base64;
          const bytes = Uint8Array.from(atob(raw), (char) => char.charCodeAt(0));
          const file = new File([bytes], handoff.image.name, { type: handoff.image.mime || "image/jpeg" });
          void importFiles([file], false);
        }
      }
    })();
  }, [loadBlankDraft, replaceDoc, resetHistory, resolveProjectDoc]);

  // ------------------------------------------------------------- project ops
  const openProject = useCallback(
    async (project: Project) => {
      setError(null);
      setPlaying(false);
      setPlayhead(0);
      setSelectedClipId(null);
      setSelectedAssetId(null);
      setAiProposal(null);
      setAiFirst(null);
      revokeBlobUrl(downloadUrlRef.current);
      setDownloadUrl(null);
      setExportJob(null);
      setExportOpen(false);
      try {
        const next = await resolveProjectDoc(project, isEnRef.current);
        replaceDoc(next);
        resetHistory();
        setSaveState("saved");
        rememberLastProject(project.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erreur");
      }
    },
    [replaceDoc, resetHistory, resolveProjectDoc],
  );

  const loadExample = useCallback(async () => {
    setError(null);
    setPlaying(false);
    setPlayhead(0);
    setSelectedClipId(null);
    setSelectedAssetId(null);
    setAiProposal(null);
    setAiFirst(null);
    revokeBlobUrl(downloadUrlRef.current);
    setDownloadUrl(null);
    setExportJob(null);
    setExportOpen(false);
    try {
      const next = await buildExampleDoc(isEnRef.current);
      replaceDoc(next);
      resetHistory();
      setSaveState("dirty");
      rememberLastProject(null);
      notify(isEnRef.current ? "Guided example loaded" : "Projet exemple guidé chargé");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    }
  }, [notify, replaceDoc, resetHistory]);

  // -------------------------------------------------------------- autosave
  useEffect(() => {
    if (saveState !== "dirty") return;
    const handle = window.setTimeout(() => {
      setSaveState("saving");
      const payload = persistableDoc(docRef.current);
      void currentUserId()
        .then((userId) => {
          if (!userId) return;
          try {
            window.localStorage.setItem(storageKey(userId, payload.projectId), JSON.stringify(payload));
          } catch {
            undefined;
          }
        })
        .catch(() => undefined);
      const key = payload.projectId ?? "blank";
      void api("/v1/editor/docs", { method: "POST", body: JSON.stringify({ key, document: payload }) })
        .then(() => setSaveState("saved"))
        .catch(() => setSaveState("saved"));
    }, 700);
    return () => window.clearTimeout(handle);
  }, [doc, saveState]);

  // ------------------------------------------------------------- waveforms
  useEffect(() => {
    for (const asset of doc.assets) {
      if (asset.kind !== "audio" || waveforms[asset.id] || !asset.url) continue;
      void waveformPeaks(asset.url).then((peaks) => setWaveforms((current) => ({ ...current, [asset.id]: peaks })));
    }
  }, [doc.assets, waveforms]);

  // -------------------------------------------------------------- playback
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const delta = (now - last) / 1000;
      last = now;
      setPlayhead((current) => {
        const next = current + delta;
        if (next >= duration) {
          setPlaying(false);
          return duration;
        }
        return next;
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, duration]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!visual || visual.track.kind !== "video") {
      video.pause();
      return;
    }
    const asset = findAsset(previewDoc, visual.clip.assetId);
    if (!asset) return;
    if (video.getAttribute("src") !== asset.url) video.src = asset.url;
    const target = visual.clip.inPoint + visual.offset;
    if (Math.abs(video.currentTime - target) > 0.12) video.currentTime = target;
    video.playbackRate = visual.clip.speed;
    video.volume = mutedPreview ? 0 : Math.min(1, visual.clip.volume * volume);
    video.style.filter = cssFilter(visual.clip);
    video.style.opacity = String(fadeOpacity(visual.clip, playhead));
    video.style.transform = `scale(${visual.clip.scale})`;
    if (playing) void video.play().catch(() => setPlaying(false));
    else video.pause();
  }, [previewDoc, visual, playhead, playing, volume, mutedPreview]);

  useEffect(() => {
    for (const item of activeAudio) {
      const node = audioRefs.current[item.clip.id];
      if (!node || !item.asset) continue;
      if (node.getAttribute("src") !== item.asset.url) node.src = item.asset.url;
      const target = item.clip.loop
        ? (item.clip.inPoint + (playhead - item.clip.start) * item.clip.speed) % Math.max(0.1, item.asset.duration)
        : item.clip.inPoint + (playhead - item.clip.start) * item.clip.speed;
      if (Math.abs(node.currentTime - target) > 0.15) node.currentTime = target;
      const local = playhead - item.clip.start;
      const length = clipDuration(item.clip);
      let gain = item.clip.volume * volume;
      if (item.clip.fadeIn > 0 && local < item.clip.fadeIn) gain *= local / item.clip.fadeIn;
      if (item.clip.fadeOut > 0 && local > length - item.clip.fadeOut) gain *= (length - local) / item.clip.fadeOut;
      node.volume = mutedPreview ? 0 : Math.max(0, Math.min(1, gain));
      node.playbackRate = item.clip.speed;
      node.loop = item.clip.loop;
      if (playing) void node.play().catch(() => undefined);
      else node.pause();
    }
    for (const [clipId, node] of Object.entries(audioRefs.current)) {
      if (!node) continue;
      if (!activeAudio.some((item) => item.clip.id === clipId)) node.pause();
    }
  }, [activeAudio, playhead, playing, volume, mutedPreview]);

  // ------------------------------------------------------------- shortcuts
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable)) return;
      if (event.key === "Escape") {
        setAiProposal((current) => (current ? null : current));
        return;
      }
      if (event.code === "Space") {
        event.preventDefault();
        setPlaying((current) => !current);
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
        event.preventDefault();
        redo();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "d") {
        event.preventDefault();
        duplicateSelected();
      }
      if (!event.ctrlKey && !event.metaKey && !event.altKey && (event.key === "s" || event.key === "S")) splitSelected();
      if (event.key === "Delete" || event.key === "Backspace") deleteSelected();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ---------------------------------------------------------------- export
  useEffect(() => {
    if (!exportJob || !EXPORT_ACTIVE.includes(exportJob.status)) return;
    const timer = window.setInterval(() => {
      void api<ExportJob>(`/v1/editor/exports/${exportJob.job_id}`)
        .then(async (job) => {
          const previous = exportJobRef.current;
          exportJobRef.current = job;
          setExportJob(job);
          if (job.status === "completed") {
            const nextUrl = await editorSignedUrl(`/v1/editor/exports/${job.job_id}/url`, `/v1/editor/exports/${job.job_id}/file`);
            setDownloadUrl((current) => {
              if (current && current !== nextUrl) revokeBlobUrl(current);
              downloadUrlRef.current = nextUrl;
              return nextUrl;
            });
            if (previous?.status !== "completed") {
              notify(isEnRef.current ? "Export ready: download is available." : "Export prêt : le téléchargement est disponible.");
            }
          }
        })
        .catch((err) => setError(err instanceof Error ? err.message : "Erreur"));
    }, 400);
    return () => window.clearInterval(timer);
  }, [exportJob, notify]);

  // ----------------------------------------------------------- clip actions
  function updateClip(clipId: string, patch: Partial<TimelineClip>, record = true, label = isEn ? "Edit clip" : "Modifier le plan") {
    commit(
      (current) => ({
        ...current,
        tracks: current.tracks.map((track) => ({
          ...track,
          clips: track.clips.map((clip) => (clip.id === clipId ? { ...clip, ...patch } : clip)),
        })),
      }),
      record,
      label,
    );
  }

  function addAssetToTrack(asset: MediaAsset, kind: TrackKind, start = playhead, trackId?: string) {
    const track = trackId
      ? docRef.current.tracks.find((item) => item.id === trackId && item.kind === kind && !item.locked)
      : docRef.current.tracks.find((item) => item.kind === kind && !item.locked);
    if (!track || !trackAccepts(kind, asset)) return;
    const clip = defaultClip({
      assetId: asset.id,
      start: clampClipStart(start),
      inPoint: 0,
      outPoint: Math.max(0.4, asset.duration),
      volume: kind === "music" ? 0.28 : 1,
      loop: kind === "music",
    });
    commit(
      (current) => ({
        ...current,
        tracks: current.tracks.map((item) => (item.id === track.id ? { ...item, clips: [...item.clips, clip] } : item)),
      }),
      true,
      isEn ? "Add clip to timeline" : "Ajouter un plan au montage",
    );
    setSelectedClipId(clip.id);
    setSelectedAssetId(null);
  }

  async function importFiles(files: FileList | File[], audioOnly: boolean) {
    setError(null);
    const queue = Array.from(files);
    if (queue.length === 0) return;
    setImporting((count) => count + 1);
    try {
      for (const file of queue) {
        const isAudio = file.type.startsWith("audio/") || /\.(mp3|wav|m4a|aac|ogg)$/i.test(file.name);
        const isVideo = file.type.startsWith("video/") || /\.(mp4|webm)$/i.test(file.name);
        const isImage = file.type.startsWith("image/") || /\.(jpg|jpeg|png|webp)$/i.test(file.name);
        if (/\.mov$/i.test(file.name) || file.type === "video/quicktime") {
          setError(isEn ? "MOV files are not accepted. Use MP4 or WebM." : "Les fichiers MOV ne sont pas acceptés. Utilise MP4 ou WebM.");
          continue;
        }
        if (audioOnly) {
          if (isVideo) {
            setError(isEn ? "Video files are not accepted in audio import." : "Les fichiers vidéo ne sont pas acceptés dans l'import audio.");
            continue;
          }
          if (!isAudio) {
            setError(isEn ? "Accepted audio: MP3, WAV, M4A, AAC, OGG." : "Audio accepté : MP3, WAV, M4A, AAC, OGG.");
            continue;
          }
        } else if (!isVideo && !isImage && !isAudio) {
          setError(isEn ? "Import a video, an image, or an audio file." : "Importe une vidéo, une image ou un fichier audio.");
          continue;
        }
        if (isAudio && file.size > AUDIO_MAX_BYTES) {
          setError(isEn ? "Audio files must be 15 MB or less." : "L'audio ne doit pas dépasser 15 Mo.");
          continue;
        }
        const url = URL.createObjectURL(file);
        const kind: MediaAsset["kind"] = isAudio ? "audio" : isImage ? "image" : "video";
        const durationValue = await mediaDuration(url, kind);
        let uploadId: string | undefined;
        try {
          const uploaded = await uploadEditorFile(file, audioOnly ? "audio" : kind);
          uploadId = uploaded.upload_id;
        } catch (err) {
          setError(err instanceof Error ? err.message : "Erreur");
        }
        const asset: MediaAsset = {
          id: uid("asset"),
          kind,
          role: audioOnly ? "voice" : "media",
          name: file.name,
          url,
          duration: durationValue,
          mime: file.type,
          uploadId,
        };
        commit(
          (current) => ({ ...current, assets: [...current.assets, asset] }),
          true,
          `Import · ${file.name}`.slice(0, 60),
        );
        setSelectedAssetId(asset.id);
        setAssetFilter((current) => {
          if (current === "all") return current;
          if (kind === "audio" && current === "audio") return current;
          if (kind === "video" && current === "video") return current;
          if (kind === "image" && current === "image") return current;
          return "all";
        });
      }
    } finally {
      setImporting((count) => Math.max(0, count - 1));
    }
  }

  function addSubtitle() {
    const clip = defaultClip({ start: clampClipStart(playhead), outPoint: 2, text: isEn ? "New subtitle" : "Nouveau sous-titre" });
    commit(
      (current) => ({
        ...current,
        tracks: current.tracks.map((track) => (track.kind === "subtitle" ? { ...track, clips: [...track.clips, clip] } : track)),
      }),
      true,
      isEn ? "Add subtitle" : "Ajouter un sous-titre",
    );
    setSelectedClipId(clip.id);
  }

  async function importSrt(file: File) {
    if (file.size > SRT_MAX_BYTES) {
      setError(isEn ? "Subtitle files must be 256 KB or less." : "Le fichier SRT ne doit pas dépasser 256 Ko.");
      return;
    }
    const text = await file.text();
    if (text.length > SRT_MAX_BYTES) {
      setError(isEn ? "Subtitle files must be 256 KB or less." : "Le fichier SRT ne doit pas dépasser 256 Ko.");
      return;
    }
    const clips = parseSrt(text);
    if (clips.length === 0) {
      setError(isEn ? "No subtitle cues found." : "Aucun sous-titre trouvé.");
      return;
    }
    commit(
      (current) => ({
        ...current,
        tracks: current.tracks.map((track) => (track.kind === "subtitle" ? { ...track, clips: [...track.clips, ...clips] } : track)),
      }),
      true,
      isEn ? "Import subtitles (.srt)" : "Importer des sous-titres (.srt)",
    );
    notify(isEn ? `${clips.length} subtitle cue${clips.length > 1 ? "s" : ""} imported.` : `${clips.length} bloc${clips.length > 1 ? "s" : ""} de sous-titres importé${clips.length > 1 ? "s" : ""}.`);
  }

  function applyTransition(kind: TransitionKind) {
    if (!selected) return;
    updateClip(selected.clip.id, { transition: kind, transitionDuration: 0.4 }, true, isEn ? "Change transition" : "Modifier la transition");
  }

  function applyEffect(patch: Partial<TimelineClip>, label?: string) {
    if (!selected) return;
    updateClip(selected.clip.id, patch, true, label ?? (isEn ? "Apply effect" : "Appliquer un effet"));
  }

  function splitSelected() {
    if (!selected || selected.track.locked) return;
    const parts = splitClip(selected.clip, playhead);
    if (!parts) return;
    commit(
      (current) => ({
        ...current,
        tracks: current.tracks.map((track) =>
          track.id === selected.track.id
            ? { ...track, clips: track.clips.flatMap((clip) => (clip.id === selected.clip.id ? parts : [clip])) }
            : track,
        ),
      }),
      true,
      isEn ? "Split clip" : "Couper le plan",
    );
    setSelectedClipId(parts[1].id);
  }

  function duplicateSelected() {
    if (!selected || selected.track.locked) return;
    const copy = { ...selected.clip, id: uid("clip"), start: clampClipStart(clipEnd(selected.clip)) };
    commit(
      (current) => ({
        ...current,
        tracks: current.tracks.map((track) => (track.id === selected.track.id ? { ...track, clips: [...track.clips, copy] } : track)),
      }),
      true,
      isEn ? "Duplicate clip" : "Dupliquer le plan",
    );
    setSelectedClipId(copy.id);
  }

  function deleteSelected() {
    if (!selected || selected.track.locked) return;
    commit(
      (current) => ({
        ...current,
        tracks: current.tracks.map((track) =>
          track.id === selected.track.id ? { ...track, clips: track.clips.filter((clip) => clip.id !== selected.clip.id) } : track,
        ),
      }),
      true,
      isEn ? "Delete clip" : "Supprimer le plan",
    );
    setSelectedClipId(null);
  }

  function onClipPointerDown(event: React.PointerEvent, clip: TimelineClip, mode: "move" | "in" | "out") {
    event.stopPropagation();
    const track = docRef.current.tracks.find((item) => item.clips.some((entry) => entry.id === clip.id));
    if (!track || track.locked) return;
    setSelectedClipId(clip.id);
    setSelectedAssetId(null);
    const label =
      mode === "move"
        ? isEn ? "Move clip" : "Déplacer le plan"
        : mode === "in"
          ? isEn ? "Trim clip start" : "Rogner le début"
          : isEn ? "Trim clip end" : "Rogner la fin";
    dragRef.current = {
      clipId: clip.id,
      mode,
      originX: event.clientX,
      start: clip.start,
      inPoint: clip.inPoint,
      outPoint: clip.outPoint,
      label,
      before: cloneDoc(docRef.current),
      pushed: false,
      moved: false,
    };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  function onClipPointerMove(event: React.PointerEvent) {
    const drag = dragRef.current;
    if (!drag) return;
    const delta = (event.clientX - drag.originX) / zoom;
    if (!drag.moved && Math.abs(event.clientX - drag.originX) < 3) return;
    const found = findClip(docRef.current, drag.clipId);
    if (!found) return;
    if (!drag.moved) {
      drag.moved = true;
      // Record history once, on the first real movement (a simple click only selects).
      pushHistory({ label: drag.label, doc: drag.before, at: Date.now() });
      drag.pushed = true;
    }
    if (drag.mode === "move") {
      const next = snapTime(docRef.current, drag.start + delta, playhead, magnet);
      updateClip(drag.clipId, { start: clampClipStart(next) }, false);
    } else if (drag.mode === "in") {
      const inPoint = Math.min(found.clip.outPoint - 0.12, Math.max(0, drag.inPoint + delta * found.clip.speed));
      const start = drag.start + (inPoint - drag.inPoint) / found.clip.speed;
      updateClip(drag.clipId, { inPoint, start: Math.max(0, start) }, false);
    } else {
      const asset = findAsset(docRef.current, found.clip.assetId);
      const maxOut = asset?.duration ?? drag.outPoint + 10;
      const outPoint = Math.max(found.clip.inPoint + 0.12, Math.min(maxOut, drag.outPoint + delta * found.clip.speed));
      updateClip(drag.clipId, { outPoint }, false);
    }
  }

  function onClipPointerUp() {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    if (drag.moved) setSaveState("dirty");
  }

  // ----------------------------------------------------------- track actions
  function updateTrack(trackId: string, patch: Partial<Pick<Track, "name" | "hidden" | "locked" | "muted">>, label: string) {
    commit(
      (current) => ({
        ...current,
        tracks: current.tracks.map((track) => (track.id === trackId ? { ...track, ...patch } : track)),
      }),
      true,
      label,
    );
  }

  function addTrack(kind: TrackKind) {
    if (docRef.current.tracks.length >= MAX_TRACKS) {
      setError(isEn ? `Maximum of ${MAX_TRACKS} tracks reached.` : `Limite de ${MAX_TRACKS} pistes atteinte.`);
      return;
    }
    const sameKind = docRef.current.tracks.filter((track) => track.kind === kind).length;
    const track: Track = {
      id: uid("track"),
      kind,
      name: `${trackKindLabel(kind, isEn)} ${sameKind + 1}`,
      locked: false,
      hidden: false,
      muted: false,
      clips: [],
    };
    commit(
      (current) => {
        const tracks = [...current.tracks];
        const sameIndexes = tracks.map((item, index) => (item.kind === kind ? index : -1)).filter((index) => index >= 0);
        let insertAt: number;
        if (sameIndexes.length > 0) insertAt = sameIndexes[sameIndexes.length - 1] + 1;
        else {
          const before = tracks.findIndex((item) => KIND_ORDER.indexOf(item.kind) > KIND_ORDER.indexOf(kind));
          insertAt = before === -1 ? tracks.length : before;
        }
        tracks.splice(insertAt, 0, track);
        return { ...current, tracks };
      },
      true,
      isEn ? "Add track" : "Ajouter une piste",
    );
  }

  // --------------------------------------------------------- doc meta/context
  function setTitle(value: string) {
    commit({ ...docRef.current, title: value }, false);
  }

  function updateDocMeta(
    patch: Partial<Pick<EditorDoc, "ratio" | "resolution" | "fps">>,
    label: string,
  ) {
    commit({ ...docRef.current, ...patch }, true, label);
  }

  function updateContext(patch: Partial<ProjectContext>, label?: string, record = true) {
    commit(
      (current) => ({ ...current, context: { ...current.context, ...patch } }),
      record,
      label ?? (isEn ? "Project context" : "Contexte du projet"),
    );
  }

  // ---------------------------------------------------------------- assistant
  function proposeAi(override?: string) {
    const command = (override ?? aiInput).trim();
    if (override !== undefined) setAiInput(override);
    const proposal = proposeAiOps(docRef.current, command, {
      isEn,
      selectedClipId,
      playhead,
      peaks: waveforms,
    });
    setAiProposal(proposal);
    setAiOpen(true);
  }

  function cancelAi() {
    setAiProposal(null);
  }

  function applyAi() {
    const proposal = aiProposal;
    if (!proposal?.nextDoc) return;
    const nextDoc = cloneDoc(proposal.nextDoc);
    commit(nextDoc, true, `IA · ${proposal.title}`);
    if (selectedClipId && !findClip(nextDoc, selectedClipId)) setSelectedClipId(null);
    setAiProposal(null);
    notify(
      isEn
        ? `Applied: ${proposal.title}. Undo is available in History.`
        : `Appliqué : ${proposal.title}. Annulation disponible dans l’historique.`,
      true,
    );
  }

  function editAiCue(clipId: string, text: string) {
    setAiProposal((current) => (current ? updateProposalCue(current, clipId, text) : current));
  }

  function clearAiFirst() {
    setAiFirst(null);
  }

  // ------------------------------------------------------------------ export
  async function startExport() {
    setError(null);
    setExportOpen(true);
    revokeBlobUrl(downloadUrlRef.current);
    setDownloadUrl(null);
    try {
      const currentDoc = docRef.current;
      if (!currentDoc.tracks.some((track) => track.clips.length > 0)) {
        setError(isEn ? "Add at least one clip to the timeline before exporting." : "Ajoute au moins un plan sur la timeline avant d'exporter.");
        setExportOpen(false);
        return;
      }
      let uploadError: string | null = null;
      const assets = await Promise.all(
        currentDoc.assets.map(async (asset) => {
          if (asset.uploadId || asset.assetId || !asset.url.startsWith("blob:")) return asset;
          try {
            const blob = await fetch(asset.url).then((response) => response.blob());
            const file = new File([blob], asset.name, { type: asset.mime || blob.type || "application/octet-stream" });
            const uploaded = await uploadEditorFile(file, asset.kind === "audio" ? "audio" : asset.kind);
            return { ...asset, uploadId: uploaded.upload_id };
          } catch (err) {
            uploadError = err instanceof Error ? err.message : "Upload error";
            return asset;
          }
        }),
      );
      const nextDoc = { ...currentDoc, assets };
      docRef.current = nextDoc;
      setDoc(nextDoc);
      const job = await api<{ job_id: string; status: string }>(`/v1/editor/exports`, {
        method: "POST",
        body: JSON.stringify({
          generation_id: nextDoc.generationId,
          project_id: nextDoc.projectId,
          timeline: toExportTimeline(nextDoc),
        }),
      });
      const initial: ExportJob = { job_id: job.job_id, status: job.status, progress: 0, elapsed_ms: 0 };
      exportJobRef.current = initial;
      setExportJob(initial);
      setExportOpen(true);
      if (uploadError) setError(uploadError);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    }
  }

  async function cancelExport() {
    if (!exportJob) return;
    try {
      const result = await api<{ status: string }>(`/v1/editor/exports/${exportJob.job_id}/cancel`, { method: "POST" });
      setExportJob((current) => (current ? { ...current, status: result.status } : current));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    }
  }

  async function retryExport() {
    if (!exportJob) return;
    try {
      const job = await api<{ job_id: string; status: string }>(`/v1/editor/exports/${exportJob.job_id}/retry`, { method: "POST" });
      const next: ExportJob = { job_id: job.job_id, status: job.status, progress: 0, elapsed_ms: 0 };
      exportJobRef.current = next;
      setExportJob(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    }
  }

  const openExportPanel = useCallback(() => {
    setExportOpen(true);
  }, []);

  const closeExportPanel = useCallback(() => {
    if (exportJobRef.current && EXPORT_ACTIVE.includes(exportJobRef.current.status)) {
      setExportOpen(false);
      return;
    }
    revokeBlobUrl(downloadUrlRef.current);
    downloadUrlRef.current = null;
    setDownloadUrl(null);
    exportJobRef.current = null;
    setExportJob(null);
    setExportOpen(false);
  }, []);

  const selectedAsset = doc.assets.find((asset) => asset.id === selectedAssetId) ?? null;
  const exporting = Boolean(exportJob && EXPORT_ACTIVE.includes(exportJob.status));

  const previewStyle = useMemo(() => {
    if (!visual) return undefined;
    return {
      filter: cssFilter(visual.clip),
      opacity: fadeOpacity(visual.clip, playhead),
      transform: visual.clip.transition === "zoom" ? `scale(${visual.clip.scale * 1.06})` : `scale(${visual.clip.scale})`,
      clipPath: visual.clip.transition === "wipe" ? `inset(0 ${Math.max(0, (1 - fadeOpacity(visual.clip, playhead)) * 100)}% 0 0)` : undefined,
    } as React.CSSProperties;
  }, [visual, playhead]);

  useEffect(() => {
    return () => {
      revokeDocBlobUrls(docRef.current);
      revokeBlobUrl(downloadUrlRef.current);
      revokeAuthorizedBlobUrls();
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  return {
    isEn, projects, doc, previewDoc, past, future, selectedClipId, setSelectedClipId, selectedAssetId, setSelectedAssetId,
    playhead, setPlayhead, playing, setPlaying, volume, setVolume, mutedPreview, setMutedPreview,
    zoom, setZoom, magnet, setMagnet, saveState, error, setError, mobilePane, setMobilePane, assetFilter, setAssetFilter,
    exportJob, exportOpen, downloadUrl, waveforms, videoRef, imageRef, audioRefs, timelineRef, fileRef, audioFileRef, srtRef,
    duration, previewDuration, selected, visual, subtitle, commit, undo, redo, jumpToHistory, beginLiveEdit, endLiveEdit,
    undoLabel: past.length > 0 ? past[past.length - 1].label : null,
    redoLabel: future.length > 0 ? future[0].label : null,
    openProject, loadExample, updateClip, addAssetToTrack, importFiles, addSubtitle, importSrt, applyTransition,
    applyEffect, splitSelected, duplicateSelected, deleteSelected, onClipPointerDown, onClipPointerMove, onClipPointerUp,
    updateTrack, addTrack, trackHeights, setTrackHeight, setTitle, updateDocMeta, updateContext,
    advanced, setAdvanced, previewScale, setPreviewScale, importing,
    aiOpen, setAiOpen, aiInput, setAiInput, aiProposal, aiFirst, clearAiFirst, proposeAi, applyAi, cancelAi, editAiCue,
    toast, notify, dismissToast,
    startExport, cancelExport, retryExport, openExportPanel, closeExportPanel,
    selectedAsset, exporting, previewStyle,
    timelineWidth: Math.max(640, (Math.max(duration, previewDuration) + 1.5) * zoom),
  };
}
