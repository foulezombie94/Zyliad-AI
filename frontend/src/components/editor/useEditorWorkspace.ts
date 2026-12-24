"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { api } from "@/lib/api";
import { apiWhenReady } from "@/lib/apiWhenReady";
import { assetPlaybackUrl, editorSignedUrl, editorUploadPaths, mediaDuration, revokeAuthorizedBlobUrls, uploadEditorFile } from "@/lib/editor/api";
import { AUDIO_MAX_BYTES, defaultClip, emptyDoc, uid } from "@/lib/editor/defaults";
import { cloneDoc, persistableDoc, sanitizeLoadedDoc, storageKey } from "@/lib/editor/document";
import { toExportTimeline } from "@/lib/editor/exportPayload";
import { cssFilter, fadeOpacity } from "@/lib/editor/preview";
import { parseSrt, SRT_MAX_BYTES } from "@/lib/editor/srt";
import { audioClipsAt, clampClipStart, clipDuration, clipEnd, findAsset, findClip, snapTime, splitClip, subtitleAt, timelineDuration, visualAt } from "@/lib/editor/timeline";
import { waveformPeaks } from "@/lib/editor/waveform";
import type { EditorDoc, ExportJob, MediaAsset, MobilePane, SaveState, TimelineClip, TrackKind, TransitionKind } from "@/lib/editor/types";
import { currentUserId } from "@/lib/sessionUser";
import type { Asset, Generation, Project } from "@/lib/types";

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
export function useEditorWorkspace() {
  const { locale } = useLanguage();
  const isEn = locale === "en";
  const [projects, setProjects] = useState<Project[]>([]);
  const [doc, setDoc] = useState<EditorDoc>(() => emptyDoc(false));
  const [past, setPast] = useState<EditorDoc[]>([]);
  const [future, setFuture] = useState<EditorDoc[]>([]);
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
  const [assetTab, setAssetTab] = useState<"media" | "audio" | "subs" | "fx">("media");
  const [exportJob, setExportJob] = useState<ExportJob | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [waveforms, setWaveforms] = useState<Record<string, number[]>>({});
  const videoRef = useRef<HTMLVideoElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const audioRefs = useRef<Record<string, HTMLAudioElement | null>>({});
  const timelineRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const audioFileRef = useRef<HTMLInputElement>(null);
  const srtRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{ clipId: string; mode: "move" | "in" | "out"; originX: number; start: number; inPoint: number; outPoint: number } | null>(null);
  const docRef = useRef(doc);
  docRef.current = doc;
  const downloadUrlRef = useRef(downloadUrl);
  downloadUrlRef.current = downloadUrl;

  const duration = timelineDuration(doc);
  const selected = findClip(doc, selectedClipId);
  const visual = visualAt(doc, playhead);
  const subtitle = subtitleAt(doc, playhead);
  const activeAudio = audioClipsAt(doc, playhead);

  const commit = useCallback((next: EditorDoc | ((current: EditorDoc) => EditorDoc), record = true) => {
    setDoc((current) => {
      const resolved = typeof next === "function" ? next(current) : next;
      if (record) {
        setPast((items) => [...items.slice(-49), cloneDoc(current)]);
        setFuture([]);
      }
      setSaveState("dirty");
      return resolved;
    });
  }, []);

  const undo = useCallback(() => {
    setPast((items) => {
      if (items.length === 0) return items;
      const previous = items[items.length - 1];
      setFuture((futureItems) => [cloneDoc(docRef.current), ...futureItems].slice(0, 50));
      setDoc(previous);
      setSaveState("dirty");
      return items.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setFuture((items) => {
      if (items.length === 0) return items;
      const next = items[0];
      setPast((pastItems) => [...pastItems, cloneDoc(docRef.current)].slice(-50));
      setDoc(next);
      setSaveState("dirty");
      return items.slice(1);
    });
  }, []);

  useEffect(() => {
    setDoc((current) => ({ ...current, tracks: current.tracks.map((track) => ({ ...track, name: emptyDoc(isEn).tracks.find((item) => item.kind === track.kind)?.name ?? track.name })) }));
  }, [isEn]);

  useEffect(() => {
    apiWhenReady<Project[]>("/v1/projects")
      .then((items) => setProjects(items.filter((project) => project.status === "ready")))
      .catch(() => undefined);
  }, []);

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
    setDoc(next);
    if (previous !== next) revokeDocBlobUrls(previous);
  }, []);

  const openProject = useCallback(async (project: Project) => {
    setError(null);
    setPlaying(false);
    setPlayhead(0);
    revokeBlobUrl(downloadUrlRef.current);
    setDownloadUrl(null);
    try {
      const userId = await currentUserId();
      const localRaw = userId ? window.localStorage.getItem(storageKey(userId, project.id)) : null;
      if (localRaw) {
        const restored = await restoreUrls(sanitizeLoadedDoc(JSON.parse(localRaw) as EditorDoc));
        replaceDoc(restored);
        setPast([]);
        setFuture([]);
        setSaveState("saved");
        return;
      }
      try {
        const remote = await api<EditorDoc>(`/v1/editor/docs/${project.id}`);
        if (remote?.tracks) {
          const restored = await restoreUrls(sanitizeLoadedDoc(remote));
          replaceDoc(restored);
          setPast([]);
          setFuture([]);
          setSaveState("saved");
          return;
        }
      } catch {
        undefined;
      }
      const generations = await api<Generation[]>(`/v1/projects/${project.id}/generations`);
      const current = generations.find((item) => item.status === "completed") ?? generations[0] ?? null;
      const next = emptyDoc(isEn);
      next.title = project.title;
      next.projectId = project.id;
      next.generationId = current?.id ?? null;
      next.ratio = project.format === "horizontal" ? "16:9" : project.format === "square" ? "1:1" : "9:16";
      if (!current) {
        replaceDoc(next);
        return;
      }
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
          name: `${isEn ? "Shot" : "Plan"} ${shot.index}`,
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
            name: `${isEn ? "Voice" : "Voix"} ${shot.index}`,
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
      replaceDoc(next);
      setPast([]);
      setFuture([]);
      setSaveState("dirty");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    }
  }, [isEn, replaceDoc, restoreUrls]);

  useEffect(() => {
    if (saveState !== "dirty") return;
    const handle = window.setTimeout(() => {
      setSaveState("saving");
      const payload = persistableDoc(docRef.current);
      void currentUserId().then((userId) => {
        if (!userId) return;
        try {
          window.localStorage.setItem(storageKey(userId, payload.projectId), JSON.stringify(payload));
        } catch {
          undefined;
        }
      }).catch(() => undefined);
      const key = payload.projectId ?? "blank";
      void api("/v1/editor/docs", { method: "POST", body: JSON.stringify({ key, document: payload }) })
        .then(() => setSaveState("saved"))
        .catch(() => setSaveState("saved"));
    }, 700);
    return () => window.clearTimeout(handle);
  }, [doc, saveState]);

  useEffect(() => {
    for (const asset of doc.assets) {
      if (asset.kind !== "audio" || waveforms[asset.id] || !asset.url) continue;
      void waveformPeaks(asset.url).then((peaks) => setWaveforms((current) => ({ ...current, [asset.id]: peaks })));
    }
  }, [doc.assets, waveforms]);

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
    const asset = findAsset(doc, visual.clip.assetId);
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
  }, [doc, visual, playhead, playing, volume, mutedPreview]);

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

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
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
      if (event.key === "s" || event.key === "S") splitSelected();
      if (event.key === "Delete" || event.key === "Backspace") deleteSelected();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (!exportJob || !["queued", "running", "cancel_requested"].includes(exportJob.status)) return;
    const timer = window.setInterval(() => {
      void api<ExportJob>(`/v1/editor/exports/${exportJob.job_id}`)
        .then(async (job) => {
          setExportJob(job);
          if (job.status === "completed") {
            const nextUrl = await editorSignedUrl(`/v1/editor/exports/${job.job_id}/url`, `/v1/editor/exports/${job.job_id}/file`);
            setDownloadUrl((current) => {
              if (current && current !== nextUrl) revokeBlobUrl(current);
              return nextUrl;
            });
          }
        })
        .catch((err) => setError(err instanceof Error ? err.message : "Erreur"));
    }, 400);
    return () => window.clearInterval(timer);
  }, [exportJob]);

  const timelineWidth = Math.max(720, duration * zoom + 80);

  function updateClip(clipId: string, patch: Partial<TimelineClip>, record = true) {
    commit((current) => ({
      ...current,
      tracks: current.tracks.map((track) => ({
        ...track,
        clips: track.clips.map((clip) => (clip.id === clipId ? { ...clip, ...patch } : clip)),
      })),
    }), record);
  }

  function addAssetToTrack(asset: MediaAsset, kind: TrackKind, start = playhead) {
    const track = doc.tracks.find((item) => item.kind === kind);
    if (!track || track.locked || !trackAccepts(kind, asset)) return;
    const clip = defaultClip({
      assetId: asset.id,
      start: clampClipStart(start),
      inPoint: 0,
      outPoint: Math.max(0.4, asset.duration),
      volume: kind === "music" ? 0.28 : 1,
      loop: kind === "music",
    });
    commit((current) => ({
      ...current,
      tracks: current.tracks.map((item) => (item.id === track.id ? { ...item, clips: [...item.clips, clip] } : item)),
    }));
    setSelectedClipId(clip.id);
  }

  async function importFiles(files: FileList | File[], audioOnly: boolean) {
    setError(null);
    for (const file of Array.from(files)) {
      const isAudio = file.type.startsWith("audio/") || /\.(mp3|wav|m4a|aac|ogg)$/i.test(file.name);
      const isVideo = file.type.startsWith("video/") || /\.(mp4|webm|mov)$/i.test(file.name);
      const isImage = file.type.startsWith("image/") || /\.(jpg|jpeg|png|webp)$/i.test(file.name);
      if (audioOnly) {
        if (isVideo) {
          setError(isEn ? "Video files are not accepted in audio import." : "Les fichiers vidéo ne sont pas acceptés dans l'import audio.");
          continue;
        }
        if (!isAudio) {
          setError(isEn ? "Accepted audio: MP3, WAV, M4A, AAC, OGG." : "Audio accepté : MP3, WAV, M4A, AAC, OGG.");
          continue;
        }
        if (file.size > AUDIO_MAX_BYTES) {
          setError(isEn ? "Audio files must be 15 MB or less." : "L'audio ne doit pas dépasser 15 Mo.");
          continue;
        }
      } else if (!isVideo && !isImage) {
        setError(isEn ? "Import a video or image." : "Importe une vidéo ou une image.");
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
        role: audioOnly ? (assetTab === "audio" ? "music" : "voice") : "media",
        name: file.name,
        url,
        duration: durationValue,
        mime: file.type,
        uploadId,
      };
      commit((current) => ({ ...current, assets: [...current.assets, asset] }));
      setSelectedAssetId(asset.id);
    }
  }

  function addSubtitle() {
    const clip = defaultClip({ start: playhead, outPoint: 2, text: isEn ? "New subtitle" : "Nouveau sous-titre" });
    commit((current) => ({
      ...current,
      tracks: current.tracks.map((track) => (track.kind === "subtitle" ? { ...track, clips: [...track.clips, clip] } : track)),
    }));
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
    commit((current) => ({
      ...current,
      tracks: current.tracks.map((track) => (track.kind === "subtitle" ? { ...track, clips: [...track.clips, ...clips] } : track)),
    }));
  }

  function applyTransition(kind: TransitionKind) {
    if (!selected) return;
    updateClip(selected.clip.id, { transition: kind, transitionDuration: 0.4 });
  }

  function applyEffect(patch: Partial<TimelineClip>) {
    if (!selected) return;
    updateClip(selected.clip.id, patch);
  }

  function splitSelected() {
    if (!selected || selected.track.locked) return;
    const parts = splitClip(selected.clip, playhead);
    if (!parts) return;
    commit((current) => ({
      ...current,
      tracks: current.tracks.map((track) =>
        track.id === selected.track.id
          ? { ...track, clips: track.clips.flatMap((clip) => (clip.id === selected.clip.id ? parts : [clip])) }
          : track,
      ),
    }));
    setSelectedClipId(parts[1].id);
  }

  function duplicateSelected() {
    if (!selected || selected.track.locked) return;
    const copy = { ...selected.clip, id: uid("clip"), start: clipEnd(selected.clip) };
    commit((current) => ({
      ...current,
      tracks: current.tracks.map((track) => (track.id === selected.track.id ? { ...track, clips: [...track.clips, copy] } : track)),
    }));
    setSelectedClipId(copy.id);
  }

  function deleteSelected() {
    if (!selected || selected.track.locked) return;
    commit((current) => ({
      ...current,
      tracks: current.tracks.map((track) =>
        track.id === selected.track.id ? { ...track, clips: track.clips.filter((clip) => clip.id !== selected.clip.id) } : track,
      ),
    }));
    setSelectedClipId(null);
  }

  function seekFromClientX(clientX: number) {
    const node = timelineRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const x = clientX - rect.left + node.scrollLeft - 92;
    setPlayhead(Math.min(duration, Math.max(0, x / zoom)));
    setPlaying(false);
  }

  function onClipPointerDown(event: React.PointerEvent, clip: TimelineClip, mode: "move" | "in" | "out") {
    event.stopPropagation();
    const track = doc.tracks.find((item) => item.clips.some((entry) => entry.id === clip.id));
    if (!track || track.locked) return;
    setSelectedClipId(clip.id);
    setPast((items) => [...items.slice(-49), cloneDoc(docRef.current)]);
    setFuture([]);
    dragRef.current = {
      clipId: clip.id,
      mode,
      originX: event.clientX,
      start: clip.start,
      inPoint: clip.inPoint,
      outPoint: clip.outPoint,
    };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  function onClipPointerMove(event: React.PointerEvent) {
    const drag = dragRef.current;
    if (!drag) return;
    const delta = (event.clientX - drag.originX) / zoom;
    const found = findClip(docRef.current, drag.clipId);
    if (!found) return;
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
    if (!dragRef.current) return;
    dragRef.current = null;
    setSaveState("dirty");
  }

  async function startExport() {
    setError(null);
    revokeBlobUrl(downloadUrlRef.current);
    setDownloadUrl(null);
    try {
      const assets = [...doc.assets];
      for (const asset of assets) {
        if (asset.uploadId || asset.assetId || !asset.url.startsWith("blob:")) continue;
        const blob = await fetch(asset.url).then((response) => response.blob());
        const file = new File([blob], asset.name, { type: asset.mime });
        const uploaded = await uploadEditorFile(file, asset.kind === "audio" ? "audio" : asset.kind);
        asset.uploadId = uploaded.upload_id;
      }
      const nextDoc = { ...doc, assets };
      setDoc(nextDoc);
      const job = await api<{ job_id: string; status: string }>(`/v1/editor/exports`, {
        method: "POST",
        body: JSON.stringify({
          generation_id: nextDoc.generationId,
          project_id: nextDoc.projectId,
          timeline: toExportTimeline(nextDoc),
        }),
      });
      setExportJob({ job_id: job.job_id, status: job.status, progress: 0, elapsed_ms: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    }
  }

  async function cancelExport() {
    if (!exportJob) return;
    const result = await api<{ status: string }>(`/v1/editor/exports/${exportJob.job_id}/cancel`, { method: "POST" });
    setExportJob((current) => (current ? { ...current, status: result.status } : current));
  }

  async function retryExport() {
    if (!exportJob) return;
    const job = await api<{ job_id: string; status: string }>(`/v1/editor/exports/${exportJob.job_id}/retry`, { method: "POST" });
    setExportJob({ job_id: job.job_id, status: job.status, progress: 0, elapsed_ms: 0 });
  }

  const selectedAsset = doc.assets.find((asset) => asset.id === selectedAssetId) ?? null;
  const exporting = Boolean(exportJob && ["queued", "running", "cancel_requested"].includes(exportJob.status));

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
    };
  }, []);

  return {
    isEn, projects, doc, past, future, selectedClipId, selectedAssetId, setSelectedAssetId,
    playhead, setPlayhead, playing, setPlaying, volume, setVolume, mutedPreview, setMutedPreview,
    zoom, setZoom, magnet, setMagnet, saveState, error, mobilePane, setMobilePane, assetTab, setAssetTab,
    exportJob, downloadUrl, waveforms, videoRef, imageRef, audioRefs, timelineRef, fileRef, audioFileRef, srtRef,
    duration, selected, visual, subtitle, commit, undo, redo, openProject, updateClip, addAssetToTrack,
    importFiles, addSubtitle, importSrt, applyTransition, applyEffect, splitSelected, duplicateSelected,
    deleteSelected, seekFromClientX, onClipPointerDown, onClipPointerMove, onClipPointerUp,
    startExport, cancelExport, retryExport, selectedAsset, exporting, previewStyle,
    timelineWidth: Math.max(720, duration * zoom + 80),
  };
}
