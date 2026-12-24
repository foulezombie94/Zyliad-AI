export type PipelineStepId = "llm" | "image" | "video" | "audio" | "subtitle";

export type VideoResolution = "480p" | "720p" | "1080p";

export type PipelineModel = {
  id: string;
  name: string;
  hintFr: string;
  hintEn: string;
  mark: string;
  logo?: string;
  cost: number;
  quality: number;
  resolutions?: VideoResolution[];
};

export type PipelineSelection = Record<PipelineStepId, string>;
export type PipelineStrategy = "manual" | "auto-best" | "auto-economy";

export const PIPELINE_STEPS: Array<{
  id: PipelineStepId;
  index: string;
  titleFr: string;
  titleEn: string;
  roleFr: string;
  roleEn: string;
}> = [
  {
    id: "llm",
    index: "1",
    titleFr: "Modèle LLM — Scénario",
    titleEn: "LLM model — Script",
    roleFr: "Écrit l'histoire, les dialogues et découpe le récit en scènes.",
    roleEn: "Writes the story, dialogue, and splits the tale into scenes.",
  },
  {
    id: "image",
    index: "2",
    titleFr: "Modèle Image — Images des scènes",
    titleEn: "Image model — Scene images",
    roleFr: "Génère les images de référence pour chaque scène.",
    roleEn: "Generates the reference images for each scene.",
  },
  {
    id: "video",
    index: "3",
    titleFr: "Modèle Vidéo — Animation",
    titleEn: "Video model — Animation",
    roleFr: "Anime les images ou génère les clips vidéo de chaque scène.",
    roleEn: "Animates the images or generates the video clips for each scene.",
  },
  {
    id: "audio",
    index: "4",
    titleFr: "Modèle Audio / TTS — Voix",
    titleEn: "Audio / TTS model — Voice",
    roleFr: "Génère les dialogues ou la narration si nécessaire.",
    roleEn: "Generates dialogue or narration when needed.",
  },
  {
    id: "subtitle",
    index: "5",
    titleFr: "Modèle de sous-titrage — Transcription",
    titleEn: "Subtitle model — Transcription",
    roleFr: "Produit les sous-titres synchronisés si une transcription est nécessaire.",
    roleEn: "Produces synced subtitles when a transcription is needed.",
  },
];

export const PIPELINE_MODELS: Record<PipelineStepId, PipelineModel[]> = {
  llm: [
    {
      id: "claude",
      name: "Claude",
      hintFr: "Scénario Anthropic, dialogues et découpage en scènes.",
      hintEn: "Anthropic script, dialogue, and scene split.",
      mark: "C",
      logo: "/models/claude.svg",
      cost: 4,
      quality: 5,
    },
    {
      id: "deepseek",
      name: "DeepSeek",
      hintFr: "Agent conversationnel pour guider la création.",
      hintEn: "Conversational agent that guides creation.",
      mark: "D",
      logo: "/models/deepseek.svg",
      cost: 1,
      quality: 3,
    },
  ],
  image: [
    {
      id: "nano-banana",
      name: "Nano Banana",
      hintFr: "Images rapides et personnages cohérents.",
      hintEn: "Fast images and consistent characters.",
      mark: "NB",
      logo: "/models/nanobanana.svg",
      cost: 2,
      quality: 4,
    },
    {
      id: "nano-banana-pro",
      name: "Nano Banana Pro",
      hintFr: "Qualité maximale, jusqu'en 4K.",
      hintEn: "Maximum quality, up to 4K.",
      mark: "NP",
      logo: "/models/nanobanana.svg",
      cost: 6,
      quality: 5,
    },
    {
      id: "seedream",
      name: "Seedream",
      hintFr: "Images 2K / 4K.",
      hintEn: "2K / 4K images.",
      mark: "Sd",
      logo: "/models/seedance.svg",
      cost: 5,
      quality: 4,
    },
    {
      id: "gpt-image",
      name: "GPT Image",
      hintFr: "Images 1K / 2K / 4K.",
      hintEn: "1K / 2K / 4K images.",
      mark: "G",
      logo: "/models/openai.svg",
      cost: 5,
      quality: 4,
    },
    {
      id: "wan-2-7",
      name: "Wan 2.7",
      hintFr: "Style alternatif pour les scènes.",
      hintEn: "Alternate style for scenes.",
      mark: "W",
      logo: "/models/qwen.svg",
      cost: 3,
      quality: 3,
    },
  ],
  video: [
    {
      id: "grok-imagine",
      name: "Grok Imagine",
      hintFr: "Volume, clips jusqu'à 30s, 480p ou 720p.",
      hintEn: "Volume, clips up to 30s, 480p or 720p.",
      mark: "Gi",
      logo: "/models/grok.svg",
      cost: 2,
      quality: 3,
      resolutions: ["480p", "720p"],
    },
    {
      id: "grok-imagine-15",
      name: "Grok Imagine 1.5",
      hintFr: "Clips de 1 à 15s, 480p, 720p ou 1080p.",
      hintEn: "Clips from 1 to 15s, 480p, 720p or 1080p.",
      mark: "G+",
      logo: "/models/grok.svg",
      cost: 3,
      quality: 3,
      resolutions: ["480p", "720p", "1080p"],
    },
    {
      id: "veo-31-lite",
      name: "Veo 3.1 Lite",
      hintFr: "Le plus rapide des Veo 3.1, 720p ou 1080p.",
      hintEn: "The fastest Veo 3.1 tier, 720p or 1080p.",
      mark: "VL",
      logo: "/models/veo.svg",
      cost: 3,
      quality: 3,
      resolutions: ["720p", "1080p"],
    },
    {
      id: "veo-31-fast",
      name: "Veo 3.1 Fast",
      hintFr: "Équilibre vitesse / rendu, 720p ou 1080p.",
      hintEn: "Speed and quality balance, 720p or 1080p.",
      mark: "VF",
      logo: "/models/veo.svg",
      cost: 5,
      quality: 4,
      resolutions: ["720p", "1080p"],
    },
    {
      id: "veo-31-quality",
      name: "Veo 3.1 Quality",
      hintFr: "Rendu le plus élevé, 720p ou 1080p.",
      hintEn: "Highest Veo render, 720p or 1080p.",
      mark: "VQ",
      logo: "/models/veo.svg",
      cost: 8,
      quality: 5,
      resolutions: ["720p", "1080p"],
    },
    {
      id: "seedance-2",
      name: "Seedance 2",
      hintFr: "Réalisme maximal, 480p, 720p ou 1080p.",
      hintEn: "Highest realism, 480p, 720p or 1080p.",
      mark: "S2",
      logo: "/models/seedance.svg",
      cost: 9,
      quality: 5,
      resolutions: ["480p", "720p", "1080p"],
    },
    {
      id: "seedance-2-fast",
      name: "Seedance 2 Fast",
      hintFr: "Génération plus rapide, 480p ou 720p.",
      hintEn: "Faster generation, 480p or 720p.",
      mark: "SF",
      logo: "/models/seedance.svg",
      cost: 6,
      quality: 4,
      resolutions: ["480p", "720p"],
    },
    {
      id: "seedance-2-mini",
      name: "Seedance 2 Mini",
      hintFr: "480p ou 720p, pour enchaîner les scènes.",
      hintEn: "480p or 720p, for chaining scenes.",
      mark: "SM",
      logo: "/models/seedance.svg",
      cost: 3,
      quality: 3,
      resolutions: ["480p", "720p"],
    },
    {
      id: "happyhorse-11",
      name: "HappyHorse 1.1",
      hintFr: "Clips de 3 à 15s, 480p, 720p ou 1080p.",
      hintEn: "Clips from 3 to 15s, 480p, 720p or 1080p.",
      mark: "HH",
      logo: "/models/happyhorse.svg",
      cost: 4,
      quality: 4,
      resolutions: ["480p", "720p", "1080p"],
    },
  ],
  audio: [
    {
      id: "native-video",
      name: "Audio natif",
      hintFr: "Voix et son générés avec le modèle vidéo.",
      hintEn: "Voice and sound generated with the video model.",
      mark: "Au",
      logo: "/models/native-audio.svg",
      cost: 0,
      quality: 3,
    },
    {
      id: "elevenlabs",
      name: "ElevenLabs",
      hintFr: "Voix de dialogue ou de narration.",
      hintEn: "Dialogue or narration voice.",
      mark: "EL",
      logo: "/models/elevenlabs.svg",
      cost: 3,
      quality: 5,
    },
  ],
  subtitle: [
    {
      id: "whisper",
      name: "Whisper",
      hintFr: "Transcription OpenAI et sous-titres synchronisés.",
      hintEn: "OpenAI transcription and synced subtitles.",
      mark: "Wh",
      logo: "/models/openai.svg",
      cost: 1,
      quality: 5,
    },
  ],
};

export const DEFAULT_PIPELINE: PipelineSelection = {
  llm: "claude",
  image: "nano-banana",
  video: "veo-31-fast",
  audio: "native-video",
  subtitle: "whisper",
};

export function pipelineModel(step: PipelineStepId, id: string) {
  return PIPELINE_MODELS[step].find((item) => item.id === id) ?? PIPELINE_MODELS[step][0];
}

export function videoResolutions(modelId: string): VideoResolution[] {
  return pipelineModel("video", modelId).resolutions ?? ["720p", "1080p"];
}

export function resolveVideoResolution(
  modelId: string,
  current?: string | null,
): VideoResolution {
  const allowed = videoResolutions(modelId);
  if (current && allowed.includes(current as VideoResolution)) {
    return current as VideoResolution;
  }
  if (allowed.includes("720p")) return "720p";
  return allowed[allowed.length - 1] ?? "720p";
}

export function pipelineCost(selection: PipelineSelection) {
  return (Object.keys(selection) as PipelineStepId[]).reduce(
    (total, step) => total + pipelineModel(step, selection[step]).cost,
    0,
  );
}

export function resolveAutoPipeline(
  strategy: "auto-best" | "auto-economy",
  credits: number | null,
): PipelineSelection {
  const pick = (step: PipelineStepId, prefer: "quality" | "cost") => {
    const models = [...PIPELINE_MODELS[step]];
    models.sort((a, b) =>
      prefer === "quality" ? b.quality - a.quality || a.cost - b.cost : a.cost - b.cost || b.quality - a.quality,
    );
    return models[0].id;
  };

  const economy: PipelineSelection = {
    llm: pick("llm", "cost"),
    image: pick("image", "cost"),
    video: pick("video", "cost"),
    audio: pick("audio", "cost"),
    subtitle: pick("subtitle", "cost"),
  };

  if (strategy === "auto-economy") return economy;

  const best: PipelineSelection = {
    llm: pick("llm", "quality"),
    image: pick("image", "quality"),
    video: pick("video", "quality"),
    audio: pick("audio", "quality"),
    subtitle: pick("subtitle", "quality"),
  };

  if (credits == null) return best;
  if (credits <= 0) return economy;
  if (credits >= pipelineCost(best)) return best;

  const fitted = { ...best };
  const steps: PipelineStepId[] = ["video", "image", "audio", "llm", "subtitle"];
  for (const step of steps) {
    if (pipelineCost(fitted) <= credits) break;
    fitted[step] = economy[step];
  }
  return pipelineCost(fitted) <= credits ? fitted : economy;
}

export function readStoredStrategy(): PipelineStrategy {
  if (typeof window === "undefined") return "auto-best";
  try {
    const raw = window.localStorage.getItem("zyliad-ask-strategy");
    return raw === "manual" || raw === "auto-best" || raw === "auto-economy" ? raw : "auto-best";
  } catch {
    return "auto-best";
  }
}

export function readStoredPipeline(): PipelineSelection {
  if (typeof window === "undefined") return DEFAULT_PIPELINE;
  try {
    const raw = window.localStorage.getItem("zyliad-ask-pipeline");
    if (!raw) return DEFAULT_PIPELINE;
    const parsed = JSON.parse(raw) as Partial<PipelineSelection>;
    return {
      llm: PIPELINE_MODELS.llm.some((item) => item.id === parsed.llm) ? parsed.llm! : DEFAULT_PIPELINE.llm,
      image: PIPELINE_MODELS.image.some((item) => item.id === parsed.image)
        ? parsed.image!
        : DEFAULT_PIPELINE.image,
      video: PIPELINE_MODELS.video.some((item) => item.id === parsed.video)
        ? parsed.video!
        : DEFAULT_PIPELINE.video,
      audio: PIPELINE_MODELS.audio.some((item) => item.id === parsed.audio)
        ? parsed.audio!
        : DEFAULT_PIPELINE.audio,
      subtitle: PIPELINE_MODELS.subtitle.some((item) => item.id === parsed.subtitle)
        ? parsed.subtitle!
        : DEFAULT_PIPELINE.subtitle,
    };
  } catch {
    return DEFAULT_PIPELINE;
  }
}
