export type Project = {
  id: string;
  workspace_id: string;
  title: string;
  prompt: string;
  format: "vertical" | "horizontal" | "square";
  duration_seconds: number;
  status: "draft" | "generating" | "ready" | "failed";
  created_at: string;
  updated_at: string;
};

export type Generation = {
  id: string;
  project_id: string;
  workspace_id: string;
  status: string;
  current_step: string | null;
  progress_completed: number;
  progress_total: number;
  error_message: string | null;
  prompt: string;
  story: Story | null;
  storyboard: Storyboard | null;
  production_plan: ProductionPlan | null;
  output_asset_id: string | null;
  estimated_credits: number | null;
  created_at: string;
};

export type Story = {
  title: string;
  logline: string;
  genre: string;
  tone: string;
  hook: string;
  beginning: string;
  conflict: string;
  climax: string;
  resolution: string;
  narration: string;
};

export type Shot = {
  id: string;
  scene: number;
  index: number;
  duration_seconds: number;
  action: string;
  dialogue: string;
  camera: string;
  emotion: string;
  setting: string;
  characters?: string[];
  continuity?: string;
  audio_mode?: string;
  speaker?: string | null;
};

export type Storyboard = {
  shots: Shot[];
};

export type ProductionPlan = {
  shots: number;
  estimated_credits: number;
  audio_mode: string;
  lipsync_shots?: string[];
};

export type Character = {
  id: string;
  name: string;
  identity: { role?: string; personality?: string };
  appearance: { description?: string; wardrobe?: string; theme?: string; source?: string; image_model?: string };
  voice: { description?: string };
  reference_asset_id?: string | null;
  created_at: string;
};

export type Series = {
  id: string;
  title: string;
  logline: string;
  theme: string;
  custom_style?: string | null;
  format: "vertical" | "horizontal" | "square";
  image_model?: string;
  video_model?: string;
  subtitles?: boolean;
  music?: boolean;
  status: "draft" | "in_progress" | "completed";
  character_count?: number;
  episode_count?: number;
  created_at: string;
  updated_at: string;
};

export type Episode = {
  id: string;
  series_id: string;
  number: number;
  title: string;
  prompt: string;
  script: string;
  summary: string;
  status: "draft" | "ready" | "generating" | "completed" | "failed";
  project_id?: string | null;
  generation_id?: string | null;
  story?: Story | null;
  created_at: string;
  updated_at: string;
};

export type EpisodeScene = {
  id: string;
  episode_id: string;
  scene_number: number;
  title: string;
  setting: string;
  action: string;
  dialogue: string;
};

export type SeriesMemory = {
  series_id: string;
  summary: string;
  events: Array<{ episode?: number; title?: string; summary?: string } | string>;
  relationships: unknown;
  locations: unknown;
  unresolved: unknown;
  character_arcs: unknown;
  updated_at: string;
};

export type SeriesDetail = Series & {
  characters: Character[];
  episodes: Episode[];
  memory: SeriesMemory;
};

export type EpisodeIdea = {
  title: string;
  prompt: string;
  summary: string;
};

export type StoryPackage = {
  brief: {
    genre: string;
    tone: string;
    audience: string;
    visual_style: string;
    duration_seconds: number;
    format: string;
    emotional_arc: string;
    objective: string;
  };
  story: Story;
  review: { passed: boolean; notes: string[] };
  characters: Array<{
    name: string;
    role: string;
    personality: string;
    appearance: string;
    wardrobe: string;
    voice: string;
  }>;
  visual: {
    lighting: string;
    palette: string;
    camera_language: string;
    atmosphere: string;
  };
  storyboard: Storyboard;
};

export type MeResponse = {
  user_id: string;
  email: string | null;
  display_name: string | null;
  workspace_id: string;
  credits: number;
};

export type ProgressEvent = {
  event: string;
  generation_id: string;
  status: string;
  progress: { completed: number; total: number };
  message: string;
};

export type NotificationItem = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  read_at: string | null;
  created_at: string;
  data: { project_id?: string; generation_id?: string };
};

export type Asset = {
  id: string;
  shot_id: string | null;
  kind: string;
  role: string;
  mime_type: string | null;
};
