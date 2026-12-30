export type Ratio = "9:16" | "16:9" | "1:1" | "4:5";
export type Resolution = "720p" | "1080p";
export type Fps = 24 | 30;
export type TrackKind = "video" | "image" | "voice" | "music" | "subtitle";
export type TransitionKind = "none" | "fade" | "dissolve" | "wipe" | "zoom";
export type AssetKind = "video" | "image" | "audio";
export type AssetRole = "media" | "music" | "voice";

export type SubtitleStyle = {
  font: string;
  size: number;
  color: string;
  outline: string;
  background: string;
  position: "top" | "center" | "bottom";
};

export type MediaAsset = {
  id: string;
  kind: AssetKind;
  role: AssetRole;
  name: string;
  url: string;
  duration: number;
  mime: string;
  assetId?: string;
  uploadId?: string;
};

export type TimelineClip = {
  id: string;
  assetId: string | null;
  start: number;
  inPoint: number;
  outPoint: number;
  speed: number;
  volume: number;
  opacity: number;
  fadeIn: number;
  fadeOut: number;
  scale: number;
  brightness: number;
  contrast: number;
  saturation: number;
  blur: number;
  transition: TransitionKind;
  transitionDuration: number;
  loop: boolean;
  text: string;
  style: SubtitleStyle;
};

export type Track = {
  id: string;
  kind: TrackKind;
  name: string;
  locked: boolean;
  hidden: boolean;
  muted: boolean;
  clips: TimelineClip[];
};

/** Persistent project context handed to the assistant on every command. */
export type ProjectContext = {
  tone: string;
  brandRules: string;
  constraints: string;
};

export type EditorDoc = {
  version: 1;
  title: string;
  generationId: string | null;
  projectId: string | null;
  ratio: Ratio;
  resolution: Resolution;
  fps: Fps;
  context: ProjectContext;
  assets: MediaAsset[];
  tracks: Track[];
};

export type HistoryEntry = {
  label: string;
  doc: EditorDoc;
  at: number;
};

export type HistoryState = {
  past: HistoryEntry[];
  present: EditorDoc;
  future: HistoryEntry[];
};

export type SaveState = "saved" | "saving" | "dirty";
export type MobilePane = "media" | "preview" | "props" | "ai";
export type AssetFilter = "all" | "video" | "audio" | "image" | "text";
export type ExportJob = {
  job_id: string;
  status: string;
  progress: number;
  elapsed_ms: number;
  error?: string | null;
  asset_id?: string | null;
  duration_seconds?: number | null;
};
