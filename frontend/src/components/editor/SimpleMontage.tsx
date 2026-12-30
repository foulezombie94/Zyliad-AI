"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Copy,
  Image as ImageIcon,
  Minus,
  Music,
  Pause,
  Play,
  Plus,
  Redo2,
  Scissors,
  Search,
  SkipBack,
  SkipForward,
  Trash2,
  Type,
  Undo2,
  Upload,
  Video,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { api } from "@/lib/api";
import { mediaDuration, uploadEditorFile, editorSignedUrl } from "@/lib/editor/api";
import { defaultClip, emptyDoc, MEDIA_ACCEPT, uid } from "@/lib/editor/defaults";
import { cloneDoc, persistableDoc, sanitizeLoadedDoc } from "@/lib/editor/document";
import { toExportTimeline } from "@/lib/editor/exportPayload";
import {
  clipDuration,
  clipEnd,
  findAsset,
  findClip,
  snapTime,
  splitClip,
  subtitleAt,
  timelineDuration,
} from "@/lib/editor/timeline";
import type { EditorDoc, ExportJob, MediaAsset, Ratio, TimelineClip, TrackKind } from "@/lib/editor/types";

const STORAGE_KEY = "zyliad-simple-cut";
const LAYOUT_KEY = "zyliad-simple-cut-layout";
const DEFAULT_PX_PER_SEC = 56;
const DEFAULT_MEDIA = 220;
const DEFAULT_MEDIA_MOBILE = 168;
const DEFAULT_INSPECT = 248;
const DEFAULT_TIMELINE = 132;
const MAX_TIMELINE = 220;
const TRACKS: Array<{ kind: TrackKind; fr: string; en: string }> = [
  { kind: "video", fr: "Plan", en: "Shot" },
  { kind: "music", fr: "Son", en: "Audio" },
  { kind: "subtitle", fr: "Texte", en: "Text" },
];

const COPY = {
  fr: {
    title: "Montage",
    back: "Retour au studio",
    import: "Importer un média",
    media: "Médias",
    search: "Rechercher un média",
    drop: "Glissez-déposez ou cliquez · vidéo, image, audio",
    emptyMedia: "Importez une vidéo, une image ou un son.",
    addTimeline: "Ajouter à la timeline",
    filters: { all: "Tout", video: "Vidéo", image: "Image", audio: "Audio" },
    emptyPreview: "Ajoutez un plan pour lancer l’aperçu.",
    missingMedia: "Réimportez ce média pour relancer l’aperçu.",
    play: "Lecture",
    pause: "Pause",
    split: "Couper",
    remove: "Supprimer",
    text: "Texte",
    export: "Exporter",
    exporting: "Export…",
    download: "Télécharger",
    addText: "Nouveau texte",
    editText: "Modifier le texte",
    editTextHint: "Cliquez le texte sur l’aperçu ou sur la piste Texte pour le modifier.",
    mov: "Les fichiers .mov ne sont pas acceptés.",
    needClip: "Ajoutez au moins un plan avant d’exporter.",
    error: "Le montage n’a pas pu aboutir.",
    resizeMedia: "Redimensionner les médias. Utilisez les flèches.",
    resizeTimeline: "Redimensionner la timeline. Utilisez les flèches.",
    zoomIn: "Agrandir la timeline",
    zoomOut: "Réduire la timeline",
    undo: "Annuler",
    redo: "Rétablir",
    end: "Fin",
    duplicate: "Dupliquer",
    mute: "Couper le son",
    unmute: "Rétablir le son",
    volume: "Volume",
    clipVolume: "Volume du plan",
    ratio: "Format",
    removeMedia: "Retirer le média",
    muteTrack: "Couper la piste",
    unmuteTrack: "Rétablir la piste",
    inspect: "Réglages",
    resizeInspect: "Redimensionner les réglages. Utilisez les flèches.",
    noSelection: "Sélectionnez un plan pour le modifier.",
  },
  en: {
    title: "Edit",
    back: "Back to studio",
    import: "Import media",
    media: "Media",
    search: "Search media",
    drop: "Drop or click · video, image, audio",
    emptyMedia: "Import a video, image, or sound.",
    addTimeline: "Add to timeline",
    filters: { all: "All", video: "Video", image: "Image", audio: "Audio" },
    emptyPreview: "Add a shot to start the preview.",
    missingMedia: "Re-import this media to restore the preview.",
    play: "Play",
    pause: "Pause",
    split: "Split",
    remove: "Delete",
    text: "Text",
    export: "Export",
    exporting: "Exporting…",
    download: "Download",
    addText: "New text",
    editText: "Edit text",
    editTextHint: "Click the text on the preview or the Text track to edit it.",
    mov: ".mov files are not accepted.",
    needClip: "Add at least one clip before exporting.",
    error: "The edit could not be completed.",
    resizeMedia: "Resize media. Use the arrow keys.",
    resizeTimeline: "Resize the timeline. Use the arrow keys.",
    zoomIn: "Enlarge the timeline",
    zoomOut: "Shrink the timeline",
    undo: "Undo",
    redo: "Redo",
    end: "End",
    duplicate: "Duplicate",
    mute: "Mute",
    unmute: "Unmute",
    volume: "Volume",
    clipVolume: "Clip volume",
    ratio: "Format",
    removeMedia: "Remove media",
    muteTrack: "Mute track",
    unmuteTrack: "Unmute track",
    inspect: "Settings",
    resizeInspect: "Resize settings. Use the arrow keys.",
    noSelection: "Select a clip to edit it.",
  },
} as const;

type DragMode = "move" | "in" | "out" | "playhead";

function planAt(doc: EditorDoc, time: number) {
  const track = doc.tracks.find((item) => item.kind === "video" && !item.hidden);
  if (!track) return null;
  const clip = [...track.clips]
    .sort((a, b) => a.start - b.start)
    .find((item) => time >= item.start && time < clipEnd(item));
  if (!clip) return null;
  return { clip, asset: findAsset(doc, clip.assetId), offset: (time - clip.start) * clip.speed };
}

function audioAt(doc: EditorDoc, time: number) {
  const items: Array<{ clip: TimelineClip; asset: MediaAsset; offset: number }> = [];
  for (const track of doc.tracks) {
    if (track.muted || track.hidden) continue;
    if (track.kind !== "music" && track.kind !== "voice" && track.kind !== "video") continue;
    for (const clip of track.clips) {
      if (time < clip.start || time >= clipEnd(clip)) continue;
      const asset = findAsset(doc, clip.assetId);
      if (!asset || (asset.kind !== "audio" && asset.kind !== "video")) continue;
      if (track.kind === "video" && asset.kind !== "video") continue;
      items.push({ clip, asset, offset: clip.inPoint + (time - clip.start) * clip.speed });
    }
  }
  return items;
}

const MEDIA_DB = "zyliad-simple-cut-media";

function openMediaDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(MEDIA_DB, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("blobs")) {
        request.result.createObjectStore("blobs");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function saveMediaBlob(id: string, blob: Blob) {
  const db = await openMediaDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("blobs", "readwrite");
    tx.objectStore("blobs").put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

async function readMediaBlob(id: string) {
  const db = await openMediaDb();
  const blob = await new Promise<Blob | null>((resolve, reject) => {
    const tx = db.transaction("blobs", "readonly");
    const request = tx.objectStore("blobs").get(id);
    request.onsuccess = () => resolve((request.result as Blob | undefined) ?? null);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return blob;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function isNarrowCut() {
  return window.matchMedia("(max-width: 860px)").matches;
}

function shortDuration(seconds: number) {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = Math.floor(safe - minutes * 60);
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

function nextStart(doc: EditorDoc, kind: TrackKind) {
  const track = doc.tracks.find((item) => item.kind === kind);
  if (!track || track.clips.length === 0) return 0;
  return Math.max(...track.clips.map((clip) => clipEnd(clip)));
}

function loadStoredDoc(isEn: boolean): EditorDoc {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyDoc(isEn);
    const parsed = sanitizeLoadedDoc(JSON.parse(raw) as EditorDoc);
    if (!parsed.tracks?.length) return emptyDoc(isEn);
    return parsed;
  } catch {
    return emptyDoc(isEn);
  }
}

export function SimpleMontage({ embedded = false }: { embedded?: boolean }) {
  const { locale } = useLanguage();
  const isEn = locale === "en";
  const copy = COPY[isEn ? "en" : "fr"];
  const [doc, setDoc] = useState<EditorDoc>(() => emptyDoc(isEn));
  const [ready, setReady] = useState(false);
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [mediaQuery, setMediaQuery] = useState("");
  const [mediaFilter, setMediaFilter] = useState<"all" | MediaAsset["kind"]>("all");
  const [mediaDrop, setMediaDrop] = useState(false);
  const [mediaWidth, setMediaWidth] = useState(DEFAULT_MEDIA);
  const [mediaHeight, setMediaHeight] = useState(DEFAULT_MEDIA_MOBILE);
  const [inspectWidth, setInspectWidth] = useState(DEFAULT_INSPECT);
  const [timelineHeight, setTimelineHeight] = useState(DEFAULT_TIMELINE);
  const [pxPerSec, setPxPerSec] = useState(DEFAULT_PX_PER_SEC);
  const [layoutReady, setLayoutReady] = useState(false);
  const [layoutNote, setLayoutNote] = useState("");
  const [previewVolume, setPreviewVolume] = useState(1);
  const [previewMuted, setPreviewMuted] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const cutRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const splitRef = useRef<{
    kind: "media" | "timeline" | "inspect";
    origin: number;
    start: number;
  } | null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRefs = useRef<Map<string, HTMLAudioElement>>(new Map());
  const docRef = useRef(doc);
  const playheadRef = useRef(playhead);
  const historyRef = useRef<EditorDoc[]>([]);
  const futureRef = useRef<EditorDoc[]>([]);
  const dragRef = useRef<{
    mode: DragMode;
    clipId: string | null;
    originX: number;
    start: number;
    inPoint: number;
    outPoint: number;
  } | null>(null);

  docRef.current = doc;
  playheadRef.current = playhead;

  const duration = useMemo(() => timelineDuration(doc), [doc]);
  const visual = planAt(doc, playhead);
  const subtitle = subtitleAt(doc, playhead);
  const selected = findClip(doc, selectedId);
  const editingClip = selected?.track.kind === "subtitle" ? selected.clip : subtitle;
  const timelineWidth = Math.max(720, (duration + 2) * pxPerSec);
  const visibleAssets = doc.assets.filter((asset) => {
    const matchesQuery = !mediaQuery.trim() || asset.name.toLowerCase().includes(mediaQuery.trim().toLowerCase());
    const matchesFilter = mediaFilter === "all" || asset.kind === mediaFilter;
    return matchesQuery && matchesFilter;
  });

  const commit = useCallback((next: EditorDoc) => {
    historyRef.current = [...historyRef.current.slice(-29), cloneDoc(docRef.current)];
    futureRef.current = [];
    setDoc(next);
  }, []);

  useEffect(() => {
    const stored = loadStoredDoc(isEn);
    setDoc(stored);
    setReady(true);
    void Promise.all(
      stored.assets.map(async (asset) => {
        if (asset.url) return asset;
        try {
          const blob = await readMediaBlob(asset.id);
          if (blob) return { ...asset, url: URL.createObjectURL(blob) };
        } catch {
          // Fall through to the uploaded file when the local blob is missing.
        }
        if (!asset.uploadId) return asset;
        try {
          const url = await editorSignedUrl(
            `/v1/editor/uploads/${encodeURIComponent(asset.uploadId)}/url`,
            `/v1/editor/uploads/${encodeURIComponent(asset.uploadId)}/file`,
          );
          return { ...asset, url };
        } catch {
          return asset;
        }
      }),
    ).then((assets) => {
      setDoc((current) => ({
        ...current,
        assets: current.assets.map((asset) => {
          const restored = assets.find((item) => item.id === asset.id);
          return restored?.url && !asset.url ? { ...asset, url: restored.url } : asset;
        }),
      }));
    });
  }, [isEn]);

  useEffect(() => {
    if (!ready) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(persistableDoc(doc)));
  }, [doc, ready]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(LAYOUT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<{ media: number; mediaH: number; inspect: number; timeline: number; zoom: number }>;
        if (typeof parsed.media === "number") setMediaWidth(clamp(parsed.media, 148, 520));
        if (typeof parsed.mediaH === "number") setMediaHeight(clamp(parsed.mediaH, 120, 360));
        if (typeof parsed.inspect === "number") setInspectWidth(clamp(parsed.inspect, 200, 360));
        if (typeof parsed.timeline === "number") setTimelineHeight(clamp(parsed.timeline, 108, MAX_TIMELINE));
        if (typeof parsed.zoom === "number") setPxPerSec(clamp(parsed.zoom, 24, 140));
      }
    } catch {
      // Keep the default panel sizes when the stored layout is unreadable.
    }
    setLayoutReady(true);
  }, []);

  useEffect(() => {
    if (!layoutReady) return;
    window.localStorage.setItem(
      LAYOUT_KEY,
      JSON.stringify({ media: mediaWidth, mediaH: mediaHeight, inspect: inspectWidth, timeline: timelineHeight, zoom: pxPerSec }),
    );
  }, [layoutReady, mediaWidth, mediaHeight, inspectWidth, timelineHeight, pxPerSec]);

  useEffect(() => {
    if (selected?.track.kind !== "subtitle") return;
    textRef.current?.focus();
    textRef.current?.select();
  }, [selectedId, selected?.track.kind]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const delta = (now - last) / 1000;
      last = now;
      const next = playheadRef.current + delta;
      if (next >= duration) {
        setPlayhead(duration);
        setPlaying(false);
        return;
      }
      setPlayhead(next);
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [playing, duration]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !visual?.asset || visual.asset.kind !== "video" || !visual.asset.url) return;
    const source = visual.asset.url;
    if (video.getAttribute("src") !== source) {
      video.src = source;
    }
    const target = visual.clip.inPoint + visual.offset;
    const sync = () => {
      if (Math.abs(video.currentTime - target) > 0.18) {
        try {
          video.currentTime = target;
        } catch {
          // Some browsers reject seeks before metadata is ready.
        }
      }
      const videoTrack = doc.tracks.find((item) => item.kind === "video");
      video.muted = previewMuted || Boolean(videoTrack?.muted);
      video.volume = Math.max(0, Math.min(1, previewVolume * visual.clip.volume));
      if (playing) void video.play().catch(() => undefined);
      else video.pause();
    };
    if (video.readyState >= 1) sync();
    else video.addEventListener("loadedmetadata", sync, { once: true });
    return () => video.removeEventListener("loadedmetadata", sync);
  }, [visual, playing, previewMuted, previewVolume, doc.tracks]);

  useEffect(() => {
    const active = audioAt(doc, playhead);
    const keep = new Set(active.map((item) => item.clip.id));
    for (const [id, node] of audioRefs.current) {
      if (!keep.has(id)) {
        node.pause();
      }
    }
    for (const item of active) {
      if (item.asset.kind === "video") continue;
      let node = audioRefs.current.get(item.clip.id);
      if (!node) {
        node = new Audio(item.asset.url);
        audioRefs.current.set(item.clip.id, node);
      }
      node.muted = previewMuted;
      node.volume = Math.max(0, Math.min(1, previewVolume * item.clip.volume));
      if (Math.abs(node.currentTime - item.offset) > 0.2) node.currentTime = item.offset;
      if (playing) void node.play().catch(() => undefined);
      else node.pause();
    }
  }, [doc, playhead, playing, previewMuted, previewVolume]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (event.code === "Space") {
        event.preventDefault();
        setPlaying((value) => !value);
      }
      if (event.key === "s" || event.key === "S") splitSelected();
      if (event.key === "Delete" || event.key === "Backspace") deleteSelected();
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
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function undo() {
    const previous = historyRef.current.pop();
    if (!previous) return;
    futureRef.current = [...futureRef.current.slice(-29), cloneDoc(docRef.current)];
    setDoc(previous);
  }

  function redo() {
    const next = futureRef.current.pop();
    if (!next) return;
    historyRef.current = [...historyRef.current.slice(-29), cloneDoc(docRef.current)];
    setDoc(next);
  }

  function updateClip(clipId: string, patch: Partial<TimelineClip>, record = true) {
    const apply = (current: EditorDoc): EditorDoc => ({
      ...current,
      tracks: current.tracks.map((track) => ({
        ...track,
        clips: track.clips.map((clip) => (clip.id === clipId ? { ...clip, ...patch } : clip)),
      })),
    });
    if (record) commit(apply(docRef.current));
    else setDoc(apply(docRef.current));
  }

  async function onImport(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    await importFiles(files);
  }

  async function importFiles(files: File[]) {
    if (files.length === 0) return;
    setError(null);
    let next = cloneDoc(docRef.current);
    for (const file of files) {
      if (file.name.toLowerCase().endsWith(".mov") || file.type === "video/quicktime") {
        setError(copy.mov);
        continue;
      }
      const kind: MediaAsset["kind"] = file.type.startsWith("audio/")
        ? "audio"
        : file.type.startsWith("image/")
          ? "image"
          : "video";
      const url = URL.createObjectURL(file);
      const durationValue = await mediaDuration(url, kind);
      const asset: MediaAsset = {
        id: uid("asset"),
        kind,
        role: kind === "audio" ? "music" : "media",
        name: file.name,
        url,
        duration: durationValue,
        mime: file.type,
      };
      try {
        const uploaded = await uploadEditorFile(file, kind);
        asset.uploadId = uploaded.upload_id;
      } catch {
        // Local preview still works if the upload is unavailable.
      }
      try {
        await saveMediaBlob(asset.id, file);
      } catch {
        // Preview still works for this session if IndexedDB is unavailable.
      }
      next = { ...next, assets: [...next.assets, asset] };
    }
    commit(next);
  }

  function addAsset(asset: MediaAsset, at?: number) {
    if (!asset.url) {
      setError(copy.missingMedia);
      return;
    }
    const trackKind: TrackKind = asset.kind === "audio" ? "music" : "video";
    const start = at ?? nextStart(docRef.current, trackKind);
    commit({
      ...docRef.current,
      tracks: docRef.current.tracks.map((track) =>
        track.kind === trackKind
          ? {
              ...track,
              clips: [
                ...track.clips,
                defaultClip({
                  assetId: asset.id,
                  start,
                  inPoint: 0,
                  outPoint: asset.duration,
                }),
              ],
            }
          : track,
      ),
    });
    if (asset.kind !== "audio") {
      setPlaying(false);
      setPlayhead(start);
    }
  }

  function addText() {
    const start = playheadRef.current;
    const clip = defaultClip({
      start,
      inPoint: 0,
      outPoint: 3,
      text: copy.addText,
    });
    commit({
      ...docRef.current,
      tracks: docRef.current.tracks.map((track) =>
        track.kind === "subtitle" ? { ...track, clips: [...track.clips, clip] } : track,
      ),
    });
    setSelectedId(clip.id);
    window.requestAnimationFrame(() => {
      textRef.current?.focus();
      textRef.current?.select();
    });
  }

  function editTextClip(clip: TimelineClip) {
    setSelectedId(clip.id);
    setPlaying(false);
    if (playheadRef.current < clip.start || playheadRef.current >= clipEnd(clip)) {
      setPlayhead(clip.start);
    }
    window.requestAnimationFrame(() => {
      textRef.current?.focus();
      textRef.current?.select();
    });
  }

  function splitSelected() {
    const current = findClip(docRef.current, selectedId) ?? planAt(docRef.current, playheadRef.current);
    const clip = current && "clip" in current ? current.clip : null;
    if (!clip) return;
    const parts = splitClip(clip, playheadRef.current);
    if (!parts) return;
    commit({
      ...docRef.current,
      tracks: docRef.current.tracks.map((track) => ({
        ...track,
        clips: track.clips.flatMap((item) => (item.id === clip.id ? parts : [item])),
      })),
    });
    setSelectedId(parts[1].id);
  }

  function deleteSelected() {
    if (!selectedId) return;
    commit({
      ...docRef.current,
      tracks: docRef.current.tracks.map((track) => ({
        ...track,
        clips: track.clips.filter((clip) => clip.id !== selectedId),
      })),
    });
    setSelectedId(null);
  }

  function duplicateSelected() {
    const found = findClip(docRef.current, selectedId);
    if (!found) return;
    const copyClip = {
      ...found.clip,
      id: uid("clip"),
      start: clipEnd(found.clip),
    };
    commit({
      ...docRef.current,
      tracks: docRef.current.tracks.map((track) =>
        track.id === found.track.id ? { ...track, clips: [...track.clips, copyClip] } : track,
      ),
    });
    setSelectedId(copyClip.id);
    setPlayhead(copyClip.start);
  }

  function removeAsset(assetId: string) {
    commit({
      ...docRef.current,
      assets: docRef.current.assets.filter((asset) => asset.id !== assetId),
      tracks: docRef.current.tracks.map((track) => ({
        ...track,
        clips: track.clips.filter((clip) => clip.assetId !== assetId),
      })),
    });
    setSelectedId(null);
  }

  function toggleTrackMute(kind: TrackKind) {
    commit({
      ...docRef.current,
      tracks: docRef.current.tracks.map((track) =>
        track.kind === kind ? { ...track, muted: !track.muted } : track,
      ),
    });
  }

  function setRatio(ratio: Ratio) {
    commit({ ...docRef.current, ratio });
  }

  function mediaMax() {
    const width = bodyRef.current?.clientWidth ?? 960;
    return Math.max(148, Math.min(520, width - inspectWidth - 280));
  }

  function inspectMax() {
    const width = bodyRef.current?.clientWidth ?? 960;
    return Math.max(200, Math.min(360, width - mediaWidth - 280));
  }

  function applyInspectSize(next: number) {
    setInspectWidth(clamp(next, 200, inspectMax()));
  }

  function timelineMax() {
    const height = cutRef.current?.clientHeight ?? 720;
    return Math.max(108, Math.min(MAX_TIMELINE, height - 280));
  }

  function applyMediaSize(next: number) {
    if (isNarrowCut()) setMediaHeight(clamp(next, 120, 360));
    else setMediaWidth(clamp(next, 148, mediaMax()));
  }

  function applyTimelineSize(next: number) {
    setTimelineHeight(clamp(next, 108, timelineMax()));
  }

  function onSplitPointerDown(event: ReactPointerEvent<HTMLButtonElement>, kind: "media" | "timeline" | "inspect") {
    if (event.button !== 0) return;
    event.preventDefault();
    const narrow = isNarrowCut();
    splitRef.current = {
      kind,
      origin: kind === "timeline" || (kind === "media" && narrow) ? event.clientY : event.clientX,
      start: kind === "timeline" ? timelineHeight : kind === "inspect" ? inspectWidth : narrow ? mediaHeight : mediaWidth,
    };
    const onMove = (moveEvent: PointerEvent) => {
      const split = splitRef.current;
      if (!split) return;
      const mobile = isNarrowCut();
      if (split.kind === "media") {
        const delta = (mobile ? moveEvent.clientY : moveEvent.clientX) - split.origin;
        applyMediaSize(split.start + delta);
        return;
      }
      if (split.kind === "inspect") {
        applyInspectSize(split.start - (moveEvent.clientX - split.origin));
        return;
      }
      applyTimelineSize(split.start - (moveEvent.clientY - split.origin));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (!splitRef.current) return;
      const active = splitRef.current.kind;
      splitRef.current = null;
      setLayoutNote(active === "media" ? copy.media : active === "inspect" ? copy.inspect : copy.title);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function onSplitKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, kind: "media" | "timeline" | "inspect") {
    const narrow = isNarrowCut();
    const step = event.shiftKey ? 32 : 16;
    if (kind === "inspect") {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        applyInspectSize(inspectWidth + step);
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        applyInspectSize(inspectWidth - step);
      }
    } else if (kind === "media") {
      if ((!narrow && event.key === "ArrowRight") || (narrow && event.key === "ArrowDown")) {
        event.preventDefault();
        applyMediaSize((narrow ? mediaHeight : mediaWidth) + step);
      }
      if ((!narrow && event.key === "ArrowLeft") || (narrow && event.key === "ArrowUp")) {
        event.preventDefault();
        applyMediaSize((narrow ? mediaHeight : mediaWidth) - step);
      }
    } else {
      if (event.key === "ArrowUp") {
        event.preventDefault();
        applyTimelineSize(timelineHeight + step);
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        applyTimelineSize(timelineHeight - step);
      }
    }
    if (event.key === "Home") {
      event.preventDefault();
      if (kind === "media") applyMediaSize(narrow ? 120 : 148);
      else if (kind === "inspect") applyInspectSize(200);
      else applyTimelineSize(108);
    }
    if (event.key === "End") {
      event.preventDefault();
      if (kind === "media") applyMediaSize(narrow ? 360 : mediaMax());
      else if (kind === "inspect") applyInspectSize(inspectMax());
      else applyTimelineSize(timelineMax());
    }
  }

  function timeFromEvent(event: ReactPointerEvent<HTMLElement>) {
    const lane = event.currentTarget.closest(".zy-cut-lanes") as HTMLElement | null;
    const rect = (lane ?? event.currentTarget).getBoundingClientRect();
    const scroll = (lane ?? event.currentTarget).scrollLeft;
    return Math.max(0, (event.clientX - rect.left + scroll) / pxPerSec);
  }

  function onLanePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest(".zy-cut-clip")) return;
    setSelectedId(null);
    setPlaying(false);
    setPlayhead(Math.min(duration, timeFromEvent(event)));
    dragRef.current = {
      mode: "playhead",
      clipId: null,
      originX: event.clientX,
      start: 0,
      inPoint: 0,
      outPoint: 0,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onClipPointerDown(event: ReactPointerEvent<HTMLElement>, clip: TimelineClip, mode: DragMode) {
    event.stopPropagation();
    setSelectedId(clip.id);
    setPlaying(false);
    dragRef.current = {
      mode,
      clipId: clip.id,
      originX: event.clientX,
      start: clip.start,
      inPoint: clip.inPoint,
      outPoint: clip.outPoint,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    if (drag.mode === "playhead") {
      setPlayhead(Math.min(Math.max(duration, 0.1), timeFromEvent(event)));
      return;
    }
    if (!drag.clipId) return;
    const delta = (event.clientX - drag.originX) / pxPerSec;
    if (drag.mode === "move") {
      const next = snapTime(docRef.current, Math.max(0, drag.start + delta), playheadRef.current, true);
      updateClip(drag.clipId, { start: next }, false);
      return;
    }
    if (drag.mode === "in") {
      const nextIn = Math.min(drag.outPoint - 0.12, Math.max(0, drag.inPoint + delta));
      const shift = nextIn - drag.inPoint;
      updateClip(drag.clipId, { inPoint: nextIn, start: Math.max(0, drag.start + shift) }, false);
      return;
    }
    const nextOut = Math.max(drag.inPoint + 0.12, drag.outPoint + delta);
    updateClip(drag.clipId, { outPoint: nextOut }, false);
  }

  function onPointerUp() {
    if (dragRef.current && dragRef.current.mode !== "playhead") {
      historyRef.current = [...historyRef.current.slice(-29), cloneDoc(docRef.current)];
    }
    dragRef.current = null;
  }

  async function startExport() {
    if (!doc.tracks.some((track) => track.clips.length > 0)) {
      setError(copy.needClip);
      return;
    }
    setExporting(true);
    setError(null);
    try {
      const assets = await Promise.all(
        doc.assets.map(async (asset) => {
          if (asset.uploadId || asset.assetId || !asset.url.startsWith("blob:")) return asset;
          const blob = await fetch(asset.url).then((response) => response.blob());
          const file = new File([blob], asset.name, { type: asset.mime || blob.type });
          const uploaded = await uploadEditorFile(file, asset.kind);
          return { ...asset, uploadId: uploaded.upload_id };
        }),
      );
      const nextDoc = { ...doc, assets };
      setDoc(nextDoc);
      const job = await api<{ job_id: string; status: string }>("/v1/editor/exports", {
        method: "POST",
        body: JSON.stringify({
          generation_id: nextDoc.generationId,
          project_id: nextDoc.projectId,
          timeline: toExportTimeline(nextDoc),
        }),
      });
      const started = Date.now();
      while (Date.now() - started < 120000) {
        const status = await api<ExportJob>(`/v1/editor/exports/${job.job_id}`);
        if (status.status === "completed") {
          const url = await editorSignedUrl(`/v1/editor/exports/${job.job_id}/url`, `/v1/editor/exports/${job.job_id}/file`);
          setDownloadUrl(url);
          setExporting(false);
          return;
        }
        if (status.status === "failed" || status.status === "cancelled") {
          throw new Error(status.error || copy.error);
        }
        await new Promise((resolve) => window.setTimeout(resolve, 800));
      }
      throw new Error(copy.error);
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.error);
      setExporting(false);
    }
  }

  return (
    <div
      ref={cutRef}
      className="zy-cut"
      data-embedded={embedded ? "true" : undefined}
      style={
        {
          "--zy-cut-media": `${mediaWidth}px`,
          "--zy-cut-media-h": `${mediaHeight}px`,
          "--zy-cut-inspect": `${inspectWidth}px`,
          "--zy-cut-timeline": `${timelineHeight}px`,
        } as CSSProperties
      }
    >
      {embedded ? null : (
        <header className="zy-cut-top">
          <Link href="/studio">{copy.back}</Link>
          <p>{copy.title}</p>
          <div className="zy-cut-top-actions">
            {downloadUrl ? (
              <a href={downloadUrl} download>
                {copy.download}
              </a>
            ) : (
              <button type="button" onClick={() => void startExport()} disabled={exporting}>
                {exporting ? copy.exporting : copy.export}
              </button>
            )}
          </div>
        </header>
      )}

      <div ref={bodyRef} className="zy-cut-body">
        <aside
          className="zy-cut-media"
          data-drop={mediaDrop ? "true" : undefined}
          onDragOver={(event) => {
            if (event.dataTransfer.types.includes("Files")) {
              event.preventDefault();
              setMediaDrop(true);
            }
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setMediaDrop(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setMediaDrop(false);
            void importFiles(Array.from(event.dataTransfer.files));
          }}
        >
          <div className="zy-cut-media-head">
            <p>{copy.media}</p>
            <span>{doc.assets.length}</span>
          </div>
          <button type="button" className="zy-cut-import" onClick={() => fileRef.current?.click()}>
            <Upload size={15} />
            <strong>{copy.import}</strong>
            <em>{copy.drop}</em>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept={MEDIA_ACCEPT}
            multiple
            hidden
            onChange={(event) => void onImport(event)}
          />
          <label className="zy-cut-media-search">
            <Search size={13} />
            <input
              type="search"
              value={mediaQuery}
              onChange={(event) => setMediaQuery(event.target.value)}
              placeholder={copy.search}
              aria-label={copy.search}
            />
          </label>
          <div className="zy-cut-media-filters" role="group" aria-label={copy.media}>
            {(["all", "video", "image", "audio"] as const).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={mediaFilter === id}
                data-active={mediaFilter === id ? "true" : undefined}
                onClick={() => setMediaFilter(id)}
              >
                {copy.filters[id]}
              </button>
            ))}
          </div>
          {visibleAssets.length === 0 ? <p className="zy-cut-muted">{copy.emptyMedia}</p> : null}
          <ul className="zy-cut-media-grid">
            {visibleAssets.map((asset) => (
              <li key={asset.id}>
                <button
                  type="button"
                  draggable
                  title={copy.addTimeline}
                  onClick={() => addAsset(asset)}
                  onDragStart={(event) => {
                    event.dataTransfer.setData("application/x-zyliad-asset", asset.id);
                    event.dataTransfer.effectAllowed = "copy";
                  }}
                >
                  <span className="zy-cut-thumb" data-kind={asset.kind}>
                    {asset.kind === "image" && asset.url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={asset.url} alt="" />
                    ) : asset.kind === "video" && asset.url ? (
                      <video src={asset.url} muted preload="metadata" />
                    ) : asset.kind === "audio" ? (
                      <Music size={18} />
                    ) : asset.kind === "image" ? (
                      <ImageIcon size={18} />
                    ) : (
                      <Video size={18} />
                    )}
                    <i>{shortDuration(asset.duration)}</i>
                  </span>
                  <span className="zy-cut-thumb-name">{asset.name}</span>
                </button>
                <button
                  type="button"
                  className="zy-cut-media-remove"
                  aria-label={`${copy.removeMedia} ${asset.name}`}
                  title={copy.removeMedia}
                  onClick={() => removeAsset(asset.id)}
                >
                  <Trash2 size={12} />
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <button
          type="button"
          className="zy-cut-split"
          data-axis="media"
          aria-label={copy.resizeMedia}
          aria-valuemin={148}
          aria-valuemax={520}
          aria-valuenow={mediaWidth}
          onPointerDown={(event) => onSplitPointerDown(event, "media")}
          onKeyDown={(event) => onSplitKeyDown(event, "media")}
          onDoubleClick={() => {
            setMediaWidth(DEFAULT_MEDIA);
            setMediaHeight(DEFAULT_MEDIA_MOBILE);
          }}
        />

        <section className="zy-cut-stage">
          <div className="zy-cut-monitor">
            <div className="zy-cut-frame" data-ratio={doc.ratio}>
              {visual?.asset?.kind === "video" && visual.asset.url ? (
                <video
                  ref={videoRef}
                  src={visual.asset.url}
                  playsInline
                  preload="auto"
                  width={1280}
                  height={720}
                />
              ) : visual?.asset?.kind === "image" && visual.asset.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={visual.asset.url} alt="" />
              ) : visual?.clip ? (
                <p>{copy.missingMedia}</p>
              ) : (
                <p>{copy.emptyPreview}</p>
              )}
              {subtitle?.text ? (
                <button
                  type="button"
                  className="zy-cut-caption"
                  onClick={() => editTextClip(subtitle)}
                >
                  {subtitle.text}
                </button>
              ) : null}
            </div>
          </div>

          <div className="zy-cut-transport" role="toolbar" aria-label={copy.title} {...{ focusgroup: "toolbar wrap" }}>
            <button type="button" aria-label={copy.undo} title={copy.undo} onClick={undo}>
              <Undo2 size={15} />
            </button>
            <button type="button" aria-label={copy.redo} title={copy.redo} onClick={redo}>
              <Redo2 size={15} />
            </button>
            <button type="button" aria-label={isEn ? "Start" : "Début"} title={isEn ? "Start" : "Début"} onClick={() => { setPlaying(false); setPlayhead(0); }}>
              <SkipBack size={15} />
            </button>
            <button
              type="button"
              aria-label={playing ? copy.pause : copy.play}
              title={playing ? copy.pause : copy.play}
              onClick={() => {
                setPlaying((value) => {
                  const next = !value;
                  const video = videoRef.current;
                  if (video) {
                    if (next) void video.play().catch(() => undefined);
                    else video.pause();
                  }
                  return next;
                });
              }}
            >
              {playing ? <Pause size={15} /> : <Play size={15} />}
            </button>
            <button
              type="button"
              aria-label={copy.end}
              title={copy.end}
              onClick={() => {
                setPlaying(false);
                setPlayhead(duration);
              }}
            >
              <SkipForward size={15} />
            </button>
            <span>
              {shortDuration(playhead)} / {shortDuration(duration)}
            </span>
            <button
              type="button"
              aria-label={previewMuted ? copy.unmute : copy.mute}
              title={previewMuted ? copy.unmute : copy.mute}
              aria-pressed={previewMuted}
              onClick={() => setPreviewMuted((value) => !value)}
            >
              {previewMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>
            <input
              className="zy-cut-volume"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={previewMuted ? 0 : previewVolume}
              aria-label={copy.volume}
              onChange={(event) => {
                setPreviewMuted(false);
                setPreviewVolume(Number(event.target.value));
              }}
            />
          </div>
        </section>

        <button
          type="button"
          className="zy-cut-split"
          data-axis="inspect"
          aria-label={copy.resizeInspect}
          aria-valuemin={200}
          aria-valuemax={360}
          aria-valuenow={inspectWidth}
          onPointerDown={(event) => onSplitPointerDown(event, "inspect")}
          onKeyDown={(event) => onSplitKeyDown(event, "inspect")}
          onDoubleClick={() => setInspectWidth(DEFAULT_INSPECT)}
        />

        <aside className="zy-cut-inspect" aria-label={copy.inspect}>
          <div className="zy-cut-inspect-head">
            <p>{copy.inspect}</p>
            {downloadUrl ? (
              <a href={downloadUrl} download>
                {copy.download}
              </a>
            ) : (
              <button type="button" onClick={() => void startExport()} disabled={exporting}>
                {exporting ? copy.exporting : copy.export}
              </button>
            )}
          </div>

          <label className="zy-cut-inspect-field">
            <span>{copy.ratio}</span>
            <select value={doc.ratio} aria-label={copy.ratio} onChange={(event) => setRatio(event.target.value as Ratio)}>
              <option value="9:16">9:16</option>
              <option value="16:9">16:9</option>
              <option value="1:1">1:1</option>
              <option value="4:5">4:5</option>
            </select>
          </label>

          <div className="zy-cut-inspect-actions">
            <button type="button" onClick={splitSelected}>
              <Scissors size={14} />
              {copy.split}
            </button>
            <button type="button" onClick={addText}>
              <Type size={14} />
              {copy.text}
            </button>
            <button type="button" onClick={duplicateSelected} disabled={!selectedId}>
              <Copy size={14} />
              {copy.duplicate}
            </button>
            <button type="button" onClick={deleteSelected} disabled={!selectedId}>
              <Trash2 size={14} />
              {copy.remove}
            </button>
          </div>

          {selected && selected.track.kind !== "subtitle" ? (
            <label className="zy-cut-inspect-field">
              <span>{copy.clipVolume}</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={selected.clip.volume}
                aria-label={copy.clipVolume}
                onChange={(event) => updateClip(selected.clip.id, { volume: Number(event.target.value) }, false)}
                onPointerUp={() => {
                  historyRef.current = [...historyRef.current.slice(-29), cloneDoc(docRef.current)];
                  futureRef.current = [];
                }}
              />
            </label>
          ) : null}

          {editingClip ? (
            <label className="zy-cut-inspect-field">
              <span>{copy.editText}</span>
              <textarea
                ref={textRef}
                className="zy-cut-text"
                value={editingClip.text}
                rows={3}
                aria-label={copy.editText}
                onFocus={() => setSelectedId(editingClip.id)}
                onChange={(event) => updateClip(editingClip.id, { text: event.target.value }, false)}
                onBlur={() => {
                  historyRef.current = [...historyRef.current.slice(-29), cloneDoc(docRef.current)];
                }}
              />
            </label>
          ) : (
            <p className="zy-cut-muted">{copy.noSelection}</p>
          )}

          <div className="zy-cut-inspect-zoom">
            <button
              type="button"
              aria-label={copy.zoomOut}
              title={copy.zoomOut}
              onClick={() => setPxPerSec((value) => clamp(value - 12, 24, 140))}
            >
              <Minus size={14} />
            </button>
            <button
              type="button"
              aria-label={copy.zoomIn}
              title={copy.zoomIn}
              onClick={() => setPxPerSec((value) => clamp(value + 12, 24, 140))}
            >
              <Plus size={14} />
            </button>
          </div>

          {error ? <p className="zy-cut-error">{error}</p> : null}
        </aside>
      </div>

      <button
        type="button"
        className="zy-cut-split"
        data-axis="timeline"
        aria-label={copy.resizeTimeline}
        aria-valuemin={108}
        aria-valuemax={MAX_TIMELINE}
        aria-valuenow={timelineHeight}
        onPointerDown={(event) => onSplitPointerDown(event, "timeline")}
        onKeyDown={(event) => onSplitKeyDown(event, "timeline")}
        onDoubleClick={() => setTimelineHeight(DEFAULT_TIMELINE)}
      />

      <div
        className="zy-cut-timeline"
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className="zy-cut-ruler" style={{ width: timelineWidth }}>
          {Array.from({ length: Math.ceil(duration) + 2 }, (_, index) => (
            <span key={index} style={{ left: index * pxPerSec }}>
              {index}s
            </span>
          ))}
          <i className="zy-cut-playhead" style={{ left: playhead * pxPerSec }} />
        </div>
        <div className="zy-cut-lanes" onPointerDown={onLanePointerDown}>
          {TRACKS.map((trackMeta) => {
            const track = doc.tracks.find((item) => item.kind === trackMeta.kind);
            return (
              <div key={trackMeta.kind} className="zy-cut-track">
                <button
                  type="button"
                  className="zy-cut-track-mute"
                  data-muted={track?.muted ? "true" : undefined}
                  aria-pressed={Boolean(track?.muted)}
                  aria-label={`${track?.muted ? copy.unmuteTrack : copy.muteTrack} ${isEn ? trackMeta.en : trackMeta.fr}`}
                  onClick={() => toggleTrackMute(trackMeta.kind)}
                >
                  {isEn ? trackMeta.en : trackMeta.fr}
                </button>
                <div
                  className="zy-cut-lane"
                  style={{ width: timelineWidth }}
                  onDragOver={(event: ReactDragEvent<HTMLDivElement>) => {
                    if (event.dataTransfer.types.includes("application/x-zyliad-asset")) event.preventDefault();
                  }}
                  onDrop={(event: ReactDragEvent<HTMLDivElement>) => {
                    event.preventDefault();
                    const assetId = event.dataTransfer.getData("application/x-zyliad-asset");
                    const asset = findAsset(docRef.current, assetId);
                    if (!asset) return;
                    const rect = event.currentTarget.getBoundingClientRect();
                    const at = Math.max(0, (event.clientX - rect.left + event.currentTarget.scrollLeft) / pxPerSec);
                    addAsset(asset, at);
                  }}
                >
                  {(track?.clips ?? []).map((clip) => {
                    const asset = findAsset(doc, clip.assetId);
                    return (
                      <div
                        key={clip.id}
                        className="zy-cut-clip"
                        data-kind={trackMeta.kind}
                        data-active={selectedId === clip.id ? "true" : undefined}
                        style={{
                          left: clip.start * pxPerSec,
                          width: Math.max(18, clipDuration(clip) * pxPerSec),
                        }}
                        onPointerDown={(event) => onClipPointerDown(event, clip, "move")}
                        onDoubleClick={() => {
                          if (trackMeta.kind === "subtitle") editTextClip(clip);
                        }}
                      >
                        <button
                          type="button"
                          className="zy-cut-handle"
                          data-edge="in"
                          aria-label={isEn ? "Trim start" : "Rogner le début"}
                          onPointerDown={(event) => onClipPointerDown(event, clip, "in")}
                        />
                        <span>{clip.text || asset?.name || copy.text}</span>
                        <button
                          type="button"
                          className="zy-cut-handle"
                          data-edge="out"
                          aria-label={isEn ? "Trim end" : "Rogner la fin"}
                          onPointerDown={(event) => onClipPointerDown(event, clip, "out")}
                        />
                      </div>
                    );
                  })}
                  <i className="zy-cut-playhead" style={{ left: playhead * pxPerSec }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="zy-cut-live" aria-live="polite">
        {layoutNote}
      </p>
    </div>
  );
}
