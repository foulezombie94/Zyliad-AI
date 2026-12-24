"use client";

import Image from "next/image";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Clapperboard,
  Coins,
  Film,
  ImagePlus,
  Music,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  UserPlus,
  Users,
  Wand2,
  X,
} from "lucide-react";
import {
  CharacterCreateDialog,
  type CharacterDraft,
} from "@/components/CharacterCreateDialog";
import { CharacterPortrait } from "@/components/CharacterPortrait";
import { useLanguage } from "@/components/LanguageProvider";
import { PipelineModelMark } from "@/components/PipelineModelMark";
import { QualityDots } from "@/components/SeriesRenderSettings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { apiWhenReady } from "@/lib/apiWhenReady";
import { fileToBase64 } from "@/lib/file";
import { clearCustomMusic, saveCustomMusic } from "@/lib/musicStore";
import {
  DEFAULT_PIPELINE,
  PIPELINE_MODELS,
  pipelineModel,
  resolveVideoResolution,
  videoResolutions,
  type VideoResolution,
} from "@/lib/pipeline-models";
import {
  readStoredTheme,
  SERIES_VIDEO_THEMES,
  storeTheme,
  THEME_IMAGES,
  themeById,
  type ThemeId,
} from "@/lib/themes";
import type { Character } from "@/lib/types";
import { cn } from "@/lib/utils";

const MODELS = PIPELINE_MODELS.video;

const DURATIONS = ["18s", "24s", "30s", "48s", "60s"] as const;
const ASPECTS = ["16:9", "9:16", "1:1"] as const;

type ModelId = (typeof MODELS)[number]["id"];
type AspectId = (typeof ASPECTS)[number];
type DurationId = (typeof DURATIONS)[number];
type QualityId = VideoResolution;

const ASPECT_TO_FORMAT: Record<AspectId, "horizontal" | "vertical" | "square"> = {
  "16:9": "horizontal",
  "9:16": "vertical",
  "1:1": "square",
};

const VIDEO_PHOTO_KEY = "zyliad-video-reference-photo";
const MAX_MUSIC_BYTES = 15 * 1024 * 1024;
const MAX_MUSIC_SECONDS = 10 * 60;
const MUSIC_EXTENSIONS = [".mp3", ".wav", ".m4a", ".aac", ".ogg"];
const MUSIC_MIMES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/mp4",
  "audio/x-m4a",
  "audio/aac",
  "audio/x-aac",
  "audio/ogg",
]);

function musicExtensionOk(file: File) {
  const name = file.name.toLowerCase();
  const extOk = MUSIC_EXTENSIONS.some((ext) => name.endsWith(ext));
  const mimeOk = !file.type || MUSIC_MIMES.has(file.type);
  return extOk && mimeOk;
}

function readMusicDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = "metadata";
    audio.onloadedmetadata = () => {
      const duration = audio.duration;
      URL.revokeObjectURL(url);
      if (!Number.isFinite(duration) || duration <= 0) {
        reject(new Error("duration"));
        return;
      }
      resolve(duration);
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("duration"));
    };
    audio.src = url;
  });
}

const QUICK_PROMPTS_FR = [
  {
    label: "Course de nuit",
    text: "Plan travelling serré sous la pluie à Tokyo, néons reflétés sur l'asphalte, rythme tendu et cinématographique.",
  },
  {
    label: "Face-à-face",
    text: "Deux silhouettes se font face dans un couloir faiblement éclairé, lent zoom avant sur le regard, tension dramatique.",
  },
  {
    label: "Plan drone",
    text: "Plan aérien au lever du soleil au-dessus d'une vallée brumeuse, lumière dorée, mouvement lent et majestueux.",
  },
];

const QUICK_PROMPTS_EN = [
  {
    label: "Night chase",
    text: "Tight tracking shot in the rain in Tokyo, neon reflections on wet asphalt, tense cinematic pacing.",
  },
  {
    label: "Standoff",
    text: "Two silhouettes face each other in a dimly lit hallway, slow push-in toward the eyes, dramatic tension.",
  },
  {
    label: "Drone reveal",
    text: "Aerial shot at sunrise over a misty valley, golden hour light, slow majestic glide.",
  },
];

function characterThemeLabel(character: Character): string | null {
  const raw = character.appearance?.theme;
  if (!raw) return null;
  return themeById(raw).name;
}

function AspectGlyph({ aspect }: { aspect: AspectId }) {
  return (
    <span
      className={cn(
        "inline-block rounded-[2px] border border-current/80",
        aspect === "16:9" && "h-2.5 w-4",
        aspect === "9:16" && "h-3.5 w-2",
        aspect === "1:1" && "size-3",
      )}
    />
  );
}

export default function VideoGenerationPage() {
  const router = useRouter();
  const { locale, t } = useLanguage();
  const isEn = locale === "en";
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const musicInputRef = useRef<HTMLInputElement>(null);

  const [videoMode, setVideoMode] = useState<"full" | "simple">("full");
  const isSimpleVideo = videoMode === "simple";
  const [mobileStep, setMobileStep] = useState(0);
  const [prompt, setPrompt] = useState("");
  const [modelId, setModelId] = useState<ModelId>("veo-31-fast");
  const [duration, setDuration] = useState<DurationId>("30s");
  const [aspect, setAspect] = useState<AspectId>("16:9");
  const [quality, setQuality] = useState<QualityId>("1080p");
  const [theme, setTheme] = useState<ThemeId>("realistic");
  const [imageModelId, setImageModelId] = useState(DEFAULT_PIPELINE.image);
  const [musicFile, setMusicFile] = useState<File | null>(null);
  const [musicError, setMusicError] = useState<string | null>(null);

  // Account characters state
  const [characters, setCharacters] = useState<Character[]>([]);
  const [charactersLoading, setCharactersLoading] = useState(true);
  const [charactersError, setCharactersError] = useState<string | null>(null);
  const [selectedCharacterIds, setSelectedCharacterIds] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");
  const [createMode, setCreateMode] = useState<"full" | "simple" | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Desktop zoom / pan canvas state
  const [zoom, setZoom] = useState(1.32);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  useEffect(() => {
    setTheme(readStoredTheme());
  }, []);

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreview(null);
      return;
    }
    const url = URL.createObjectURL(photoFile);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  useEffect(() => {
    let active = true;
    setCharactersLoading(true);
    setCharactersError(null);
    apiWhenReady<Character[]>("/v1/characters")
      .then((rows) => {
        if (active) setCharacters(rows ?? []);
      })
      .catch((err) => {
        if (active) {
          setCharactersError(
            err instanceof Error ? err.message : isEn ? "Failed to load cast" : "Impossible de charger vos personnages",
          );
        }
      })
      .finally(() => {
        if (active) setCharactersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isEn]);

  const mobileSteps = isSimpleVideo
    ? (["idea", "cast", "video", "format", "review"] as const)
    : (["idea", "cast", "video", "image", "theme", "format", "review"] as const);
  const safeMobileStep = Math.min(mobileStep, mobileSteps.length - 1);
  const currentMobileStep = mobileSteps[safeMobileStep];
  const mobileStepLabel = {
    idea: t.videoStepIdea,
    cast: t.videoStepCast,
    video: t.videoStepVideo,
    image: t.videoStepImage,
    theme: t.videoStepTheme,
    format: t.videoStepSettings,
    review: t.videoStepReview,
  }[currentMobileStep];

  function mobileStepClass(step: string) {
    return currentMobileStep === step ? "" : "max-lg:hidden";
  }

  const selectedModel = MODELS.find((item) => item.id === modelId) ?? MODELS[0];
  const selectedImageModel = pipelineModel("image", imageModelId);
  const availableQualities = videoResolutions(modelId);
  const activeTheme = themeById(theme);

  function selectModel(nextId: ModelId) {
    setModelId(nextId);
    setQuality((current) => resolveVideoResolution(nextId, current));
  }
  const canGenerate = prompt.trim().length >= 12;
  const quickPrompts = isEn ? QUICK_PROMPTS_EN : QUICK_PROMPTS_FR;

  const selectedCharacters = useMemo(() => {
    const byId = new Map(characters.map((c) => [c.id, c]));
    return selectedCharacterIds
      .map((id) => byId.get(id))
      .filter((c): c is Character => Boolean(c));
  }, [characters, selectedCharacterIds]);

  const filteredPickerCharacters = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return characters;
    return characters.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.appearance?.description ?? "").toLowerCase().includes(q) ||
        (c.appearance?.theme ?? "").toLowerCase().includes(q),
    );
  }, [characters, pickerSearch]);

  function toggleCharacter(id: string) {
    setSelectedCharacterIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  async function handleCreateCharacter(draft: CharacterDraft) {
    const created = await api<Character>("/v1/characters", {
      method: "POST",
      body: JSON.stringify(draft),
    });
    setCharacters((current) => [created, ...current]);
    setSelectedCharacterIds((current) =>
      current.includes(created.id) ? current : [created.id, ...current],
    );
    setPickerSearch("");
  }

  function clampZoom(value: number) {
    return Math.min(1.5, Math.max(0.55, Number(value.toFixed(2))));
  }

  function onCanvasWheel(event: ReactWheelEvent<HTMLDivElement>) {
    event.preventDefault();
    setZoom((current) => clampZoom(current + (event.deltaY > 0 ? -0.08 : 0.08)));
  }

  function onCanvasPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    if ((event.target as HTMLElement).closest("[data-canvas-interactive]")) return;
    dragRef.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onCanvasPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return;
    setPan({
      x: dragRef.current.panX + (event.clientX - dragRef.current.x),
      y: dragRef.current.panY + (event.clientY - dragRef.current.y),
    });
  }

  function onCanvasPointerUp() {
    dragRef.current = null;
  }

  async function generate() {
    if (!canGenerate) return;
    const basePrompt = prompt.trim();
    const cast = selectedCharacters;
    const castBlock = cast.length
      ? `\n\n${isEn ? "Selected characters" : "Personnages"}:\n${cast
          .map((c) => {
            const desc = (c.appearance?.description ?? "").trim();
            return desc ? `- ${c.name}: ${desc}` : `- ${c.name}`;
          })
          .join("\n")}`
      : "";
    const photoNote =
      isSimpleVideo && photoFile
        ? `\n\n${isEn ? "Reference photo attached for this video." : "Photo de référence jointe pour cette vidéo."}`
        : "";

    const params = new URLSearchParams({
      prompt: `${basePrompt}${castBlock}${photoNote}`,
      format: ASPECT_TO_FORMAT[aspect],
      duration: duration.replace("s", ""),
      quality,
      model: modelId,
      mode: videoMode,
    });
    if (!isSimpleVideo) {
      params.set("theme", theme);
      params.set("image_model", imageModelId);
      params.set("music", musicFile ? "1" : "0");
      if (musicFile) params.set("music_file", "1");
    }
    if (cast.length > 0) {
      params.set("characters", cast.map((c) => c.name).join(","));
    }
    try {
      if (isSimpleVideo && photoFile) {
        const image = await fileToBase64(photoFile);
        sessionStorage.setItem(
          VIDEO_PHOTO_KEY,
          JSON.stringify({ base64: image.base64, mime: image.mime, name: photoFile.name }),
        );
        params.set("photo", "1");
      } else {
        sessionStorage.removeItem(VIDEO_PHOTO_KEY);
      }
      if (!isSimpleVideo && musicFile) {
        await saveCustomMusic(musicFile);
      } else {
        await clearCustomMusic();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : isEn ? "Could not read the file." : "Impossible de lire le fichier.";
      if (musicFile) setMusicError(message);
      else setPhotoError(message);
      return;
    }
    router.push(`/studio/production?${params.toString()}`);
  }

  // Shared dark cinema shot frame used on both desktop interactive stage and mobile inline preview
  function renderShotFrame(mode: "desktop" | "mobile") {
    return (
      <div
        className={cn(
          "relative mx-auto overflow-hidden rounded-2xl bg-[#0e1013] shadow-[0_24px_70px_rgba(0,0,0,0.55)] ring-1 ring-[#d1fe17]/40 transition-[width,height] duration-200",
          mode === "desktop" && aspect === "9:16" && "h-[420px] w-[236px] xl:h-[460px] xl:w-[258px]",
          mode === "desktop" && aspect === "1:1" && "size-[340px] xl:size-[380px]",
          mode === "desktop" && aspect === "16:9" && "h-[280px] w-[498px] xl:h-[315px] xl:w-[560px]",
          mode === "mobile" && aspect === "16:9" && "aspect-video w-full max-w-[220px]",
          mode === "mobile" && aspect === "1:1" && "aspect-square w-full max-w-[132px]",
          mode === "mobile" && aspect === "9:16" && "aspect-[9/16] h-[120px] w-auto",
        )}
      >
        {/* Subtle atmospheric theme preview */}
        {isSimpleVideo && photoPreview ? (
          <img
            src={photoPreview}
            alt=""
            className={cn(
              "absolute inset-0 h-full w-full object-cover transition-all duration-500",
              prompt.trim() ? "scale-105 opacity-45" : "scale-105 opacity-35",
            )}
          />
        ) : !isSimpleVideo ? (
          <Image
            src={THEME_IMAGES[theme]}
            alt={activeTheme.name}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 640px"
            className={cn(
              "object-cover transition-all duration-500",
              prompt.trim() ? "scale-105 opacity-30 blur-[2px]" : "scale-105 opacity-20 blur-[4px]",
            )}
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-[#090a0c] via-[#090a0c]/55 to-[#090a0c]/45" />

        {/* Subtle viewfinder corner brackets */}
        <span className="pointer-events-none absolute left-3 top-3 size-4 rounded-tl-md border-l-2 border-t-2 border-[#d1fe17]/60" />
        <span className="pointer-events-none absolute right-3 top-3 size-4 rounded-tr-md border-r-2 border-t-2 border-[#d1fe17]/60" />
        <span className="pointer-events-none absolute bottom-3 left-3 size-4 rounded-bl-md border-b-2 border-l-2 border-[#d1fe17]/60" />
        <span className="pointer-events-none absolute bottom-3 right-3 size-4 rounded-br-md border-b-2 border-r-2 border-[#d1fe17]/60" />

        <div className="relative z-10 flex h-full flex-col justify-between p-2.5 sm:p-3">
          {/* Top overlay HUD */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white/90 ring-1 ring-white/10 backdrop-blur-md">
              <span className="size-1.5 rounded-full bg-[#d1fe17]" />
              <span>01</span>
              <span className="text-white/40">·</span>
              <span>{aspect}</span>
              <span className="text-white/40">·</span>
              <span>{duration}</span>
              <span className="hidden text-white/40 sm:inline">·</span>
              <span className="hidden sm:inline">{quality}</span>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2 py-1 text-[11px] text-white/85 ring-1 ring-white/10 backdrop-blur-md">
              <PipelineModelMark model={selectedModel} className="size-4 rounded" />
              <span className="max-w-[110px] truncate">{selectedModel.name}</span>
            </div>
          </div>

          {/* Center casting strip or idle cinema mark */}
          <div className="my-auto flex flex-col items-center justify-center py-1.5 text-center">
            {selectedCharacters.length > 0 ? (
              <div
                data-canvas-interactive
                className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5"
              >
                {selectedCharacters.map((char) => (
                  <div
                    key={char.id}
                    className="group relative flex flex-col items-center gap-1 rounded-xl bg-black/45 p-1.5 ring-1 ring-white/15 backdrop-blur-md"
                  >
                    <div
                      className={cn(
                        "relative overflow-hidden rounded-lg bg-[#141618]",
                        aspect === "9:16" ? "size-9" : "size-10 sm:size-11",
                      )}
                    >
                      <CharacterPortrait
                        assetId={char.reference_asset_id}
                        name={char.name}
                        className="text-lg"
                      />
                    </div>
                    <span className="max-w-[72px] truncate text-[10px] font-medium text-white">
                      {char.name}
                    </span>
                    <button
                      type="button"
                      data-canvas-interactive
                      aria-label={isEn ? `Remove ${char.name}` : `Retirer ${char.name}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        toggleCharacter(char.id);
                      }}
                      className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-[#16181c] text-white/80 ring-1 ring-white/20 transition-colors hover:bg-[#d1fe17] hover:text-black"
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  data-canvas-interactive
                  onClick={(event) => {
                    event.stopPropagation();
                    setPickerOpen(true);
                  }}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-white/25 bg-black/30 px-2.5 py-2 text-white/75 backdrop-blur-md transition-colors hover:border-[#d1fe17]/60 hover:text-[#d1fe17]",
                    aspect === "9:16" ? "h-[58px] w-[50px]" : "h-[64px] w-[56px]",
                  )}
                >
                  <UserPlus size={16} />
                  <span className="text-[10px] font-medium">
                    {isEn ? "Cast" : "Ajouter"}
                  </span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <div className="grid size-9 place-items-center rounded-xl bg-black/45 text-[#d1fe17] ring-1 ring-white/10 backdrop-blur-md">
                  <Clapperboard size={16} strokeWidth={1.7} />
                </div>
                {!prompt.trim() ? (
                  <>
                    <p className="max-w-[260px] text-xs font-medium text-white/85 sm:text-sm">
                      {t.videoCanvasEmpty}
                    </p>
                    <div
                      data-canvas-interactive
                      className="mt-1 flex flex-wrap items-center justify-center gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => promptRef.current?.focus()}
                        className="rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-medium text-white backdrop-blur-md transition-colors hover:bg-white/20"
                      >
                        {t.videoFocusPrompt}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPickerOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#d1fe17]/15 px-3 py-1.5 text-[11px] font-medium text-[#d1fe17] ring-1 ring-[#d1fe17]/30 backdrop-blur-md transition-colors hover:bg-[#d1fe17]/25"
                      >
                        <Users size={12} />
                        {isEn ? "Add character" : "Ajouter un personnage"}
                      </button>
                      {isSimpleVideo ? (
                        <button
                          type="button"
                          onClick={() => photoInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-medium text-white backdrop-blur-md transition-colors hover:bg-white/20"
                        >
                          <ImagePlus size={12} />
                          {isEn ? "Upload photo" : "Importer une photo"}
                        </button>
                      ) : null}
                    </div>
                  </>
                ) : null}
              </div>
            )}
          </div>

          {/* Bottom live prompt caption */}
          <div className="flex items-end justify-between gap-3">
            {prompt.trim() ? (
              <div className="min-w-0 flex-1 rounded-xl bg-black/55 px-3 py-2 ring-1 ring-white/10 backdrop-blur-md">
                <p className="line-clamp-2 text-xs leading-relaxed text-white sm:text-[13px]">
                  {prompt.trim()}
                </p>
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-[10px] text-white/65 ring-1 ring-white/10 backdrop-blur-md">
                <Film size={11} />
                {isSimpleVideo ? quality : activeTheme.name}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[#0c0d0f]">
      {/* Compact studio top bar */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] bg-[#0c0d0f]/95 px-3 py-1.5 backdrop-blur-md md:px-4">
        <Tabs
          value={videoMode}
          onValueChange={(value) => {
            if (value === "full" || value === "simple") {
              setVideoMode(value);
              setMobileStep(0);
            }
          }}
        >
          <TabsList className="h-8 bg-[#14161a]">
            <TabsTrigger value="full" className="px-2 text-[11px] sm:px-2.5 sm:text-xs">
              {t.videoModeFull}
            </TabsTrigger>
            <TabsTrigger value="simple" className="px-2 text-[11px] sm:px-2.5 sm:text-xs">
              {t.videoModeSimple}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex items-center gap-2">
          {selectedCharacters.length > 0 ? (
            <Badge
              variant="outline"
              className="hidden gap-1.5 rounded-full border-[#d1fe17]/30 bg-[#d1fe17]/10 px-2.5 py-1 text-[11px] text-[#d1fe17] sm:inline-flex"
            >
              <Users size={12} />
              {selectedCharacters.length}{" "}
              {selectedCharacters.length === 1
                ? isEn
                  ? "character"
                  : "personnage"
                : isEn
                  ? "characters"
                  : "personnages"}
            </Badge>
          ) : null}
          <Badge
            variant="outline"
            className="hidden gap-1.5 rounded-full border-white/10 px-2.5 py-1 text-[11px] text-[#a0a3a8] md:inline-flex"
          >
            <PipelineModelMark model={selectedModel} className="size-3.5 rounded" />
            {selectedModel.name}
          </Badge>
          <Badge
            variant="outline"
            className="rounded-full border-white/10 px-2.5 py-1 text-[11px] text-[#8f9298]"
          >
            {aspect} · {duration}
          </Badge>
        </div>
      </header>

      {/* Main split workspace: stage + inspector */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:grid lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_410px]">
        {/* Mobile / tablet inline preview stage */}
        <section
          className={cn(
            "shrink-0 border-b border-white/[0.06] bg-[#101114] px-3 py-2 lg:hidden",
            currentMobileStep !== "review" && "hidden",
          )}
        >
          {renderShotFrame("mobile")}
        </section>

        {/* Desktop interactive zoom / pan dot-grid stage */}
        <section className="relative hidden min-h-0 flex-col overflow-hidden bg-[#101114] lg:flex">
          <div
            className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
            onWheel={onCanvasWheel}
            onPointerDown={onCanvasPointerDown}
            onPointerMove={onCanvasPointerMove}
            onPointerUp={onCanvasPointerUp}
            onPointerCancel={onCanvasPointerUp}
            style={{
              backgroundColor: "#101114",
              backgroundImage: "radial-gradient(rgba(255,255,255,0.08) 1px, transparent 1px)",
              backgroundSize: `${20 * zoom}px ${20 * zoom}px`,
              backgroundPosition: `${pan.x}px ${pan.y}px`,
            }}
          >
            <div
              className="absolute left-1/2 top-1/2"
              style={{
                transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) scale(${zoom})`,
              }}
            >
              <div className="mb-2.5 flex items-center justify-between gap-3 px-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-[#8a8d94]">01</span>
                  <span className="text-xs font-medium text-white">{t.videoShotLabel}</span>
                  <span className="text-[11px] text-[#8a8d94]">
                    {isSimpleVideo ? quality : `${activeTheme.name} · ${quality}`}
                  </span>
                </div>
                {selectedCharacters.length > 0 ? (
                  <span className="text-[11px] text-[#d1fe17]">
                    {selectedCharacters.map((c) => c.name).join(", ")}
                  </span>
                ) : null}
              </div>
              {renderShotFrame("desktop")}
            </div>
          </div>

          {/* Floating glass zoom toolbar */}
          <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center">
            <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#14161a]/90 px-2 py-1 shadow-xl backdrop-blur-md">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="size-7 rounded-full text-[#b0b3b8] hover:text-white"
                aria-label={t.videoCanvasZoom}
                onClick={() => setZoom((current) => clampZoom(current - 0.1))}
              >
                <Minus size={13} />
              </Button>
              <span className="min-w-[44px] text-center font-mono text-[11px] text-[#c4c6ca]">
                {Math.round(zoom * 100)}%
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="size-7 rounded-full text-[#b0b3b8] hover:text-white"
                aria-label={t.videoCanvasZoom}
                onClick={() => setZoom((current) => clampZoom(current + 0.1))}
              >
                <Plus size={13} />
              </Button>
              <div className="mx-1 h-4 w-px bg-white/10" />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 gap-1 rounded-full px-2.5 text-[11px] text-[#b0b3b8] hover:text-white"
                onClick={() => {
                  setZoom(1.32);
                  setPan({ x: 0, y: 0 });
                }}
              >
                <RotateCcw size={11} />
                {t.videoCanvasFit}
              </Button>
            </div>
          </div>
        </section>

        {/* Right studio inspector */}
        <aside className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#0f1013] lg:border-l lg:border-white/[0.06]">
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-3 py-2 sm:px-4">
            <div className="shrink-0 lg:hidden">
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-[#8f939c]">
                <span>
                  {safeMobileStep + 1}/{mobileSteps.length} · {mobileStepLabel}
                </span>
              </div>
              <div className="flex gap-1">
                {mobileSteps.map((step, index) => (
                  <span
                    key={step}
                    className={cn(
                      "h-1 flex-1 rounded-full",
                      index <= safeMobileStep ? "bg-[#d1fe17]" : "bg-white/10",
                    )}
                  />
                ))}
              </div>
            </div>
            {/* 1. Prompt */}
            <div className={cn("relative z-0 flex min-h-0 flex-1 flex-col gap-1.5", mobileStepClass("idea"))}>
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="video-prompt" className="text-xs font-medium uppercase tracking-wider text-[#9a9ea6]">
                  {t.prompt}
                </Label>
                <span
                  className={cn(
                    "font-mono text-[10px]",
                    canGenerate ? "text-[#d1fe17]" : "text-[#7a7d85]",
                  )}
                >
                  {prompt.trim().length} / 12+
                </span>
              </div>
              <Textarea
                id="video-prompt"
                ref={promptRef}
                className="field-sizing-fixed min-h-[56px] flex-1 resize-none overflow-y-auto rounded-xl border-white/[0.08] bg-[#15171b] text-[16px] leading-snug text-white placeholder:text-[#666a72] focus-visible:border-[#d1fe17]/50 sm:text-sm"
                placeholder={t.videoPrompt}
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
              />
              {!prompt.trim() ? (
                <div className="flex shrink-0 flex-wrap gap-1">
                  {quickPrompts.map((idea) => (
                    <button
                      key={idea.label}
                      type="button"
                      onClick={() => setPrompt(idea.text)}
                      className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] px-2 py-1 text-[11px] text-[#c2c5ca] ring-1 ring-white/[0.07] transition-colors hover:bg-white/[0.1] hover:text-white"
                    >
                      <Sparkles size={10} className="text-[#d1fe17]" />
                      {idea.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            {isSimpleVideo ? (
              <div className={cn("shrink-0 space-y-1", mobileStepClass("idea"))}>
                <Label htmlFor="video-photo" className="text-xs font-medium uppercase tracking-wider text-[#9a9ea6]">
                  {isEn ? "Photo" : "Photo"}
                </Label>
                <input
                  ref={photoInputRef}
                  id="video-photo"
                  type="file"
                  hidden
                  accept="image/png,image/jpeg,image/webp,image/heic,image/heif,image/*"
                  onChange={(event) => {
                    const chosen = event.target.files?.[0] ?? null;
                    setPhotoFile(chosen);
                    setPhotoError(null);
                  }}
                />
                {photoPreview ? (
                  <div className="flex items-center gap-2.5 rounded-xl bg-[#101114] p-2 ring-1 ring-white/[0.12]">
                    <img src={photoPreview} alt="" className="size-12 shrink-0 rounded-lg object-cover" />
                    <span className="min-w-0 flex-1 truncate text-xs text-[#bdbdbd]">{photoFile?.name}</span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-7 rounded-md px-2 text-[11px]"
                      onClick={() => photoInputRef.current?.click()}
                    >
                      {isEn ? "Change" : "Changer"}
                    </Button>
                    <button
                      type="button"
                      aria-label={isEn ? "Remove photo" : "Retirer la photo"}
                      onClick={() => {
                        setPhotoFile(null);
                        if (photoInputRef.current) photoInputRef.current.value = "";
                      }}
                      className="grid size-7 place-items-center rounded-md bg-white/[0.06] text-[#bdbdbd] transition-colors hover:bg-white/[0.12] hover:text-white"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="flex h-9 w-full items-center gap-2 rounded-lg border border-dashed border-white/[0.16] bg-[#101114] px-2.5 text-left outline-none transition-colors hover:border-[#d1fe17]/50 hover:bg-white/[0.03]"
                  >
                    <span className="grid size-7 place-items-center rounded-lg bg-[#d1fe17]/12 text-[#d1fe17]">
                      <ImagePlus size={15} />
                    </span>
                    <span className="text-sm font-medium text-white">
                      {isEn ? "Upload a photo" : "Importer une photo"}
                    </span>
                    <span className="ml-auto text-[10px] text-[#828282]">PNG, JPG</span>
                  </button>
                )}
                {photoError ? <p className="text-xs text-[#fa0019]">{photoError}</p> : null}
              </div>
            ) : null}

            {/* 2. Account Characters Casting */}
            <div className={cn("relative z-10 flex shrink-0 flex-col space-y-1.5 rounded-xl bg-[#14161a] p-2 ring-1 ring-white/[0.07] max-lg:min-h-0 max-lg:overflow-hidden", "max-lg:flex-1 max-lg:basis-0", mobileStepClass("cast"))}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="grid size-6 place-items-center rounded-lg bg-[#d1fe17]/12 text-[#d1fe17]">
                    <Users size={13} />
                  </span>
                  <span className="text-xs font-medium text-white">
                    {isEn ? "Character" : "Personnage"}
                  </span>
                  {selectedCharacters.length > 0 ? (
                    <span className="rounded-full bg-[#d1fe17] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-black">
                      {selectedCharacters.length}
                    </span>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 rounded-lg px-2 text-xs text-[#d1fe17] hover:bg-[#d1fe17]/10 hover:text-[#d1fe17]"
                  onClick={() => setPickerOpen(true)}
                >
                  <Plus size={12} />
                  {isEn ? "Browse" : "Gérer"}
                </Button>
              </div>

              {/* Inline quick-toggle strip of account characters */}
              {charactersLoading ? (
                <div className="flex gap-2 overflow-hidden">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-12 w-11 shrink-0 animate-pulse rounded-lg bg-white/[0.05]"
                    />
                  ))}
                </div>
              ) : characters.length > 0 ? (
                <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 [scrollbar-width:none] max-lg:mx-0 max-lg:grid max-lg:min-h-0 max-lg:flex-1 max-lg:grid-cols-3 max-lg:content-start max-lg:gap-2 max-lg:overflow-y-auto max-lg:px-0 [&::-webkit-scrollbar]:hidden">
                  {characters.map((char) => {
                    const active = selectedCharacterIds.includes(char.id);
                    return (
                      <button
                        key={char.id}
                        type="button"
                        onClick={() => toggleCharacter(char.id)}
                        className={cn(
                          "group relative flex w-[50px] shrink-0 flex-col items-center gap-0.5 rounded-lg p-0.5 text-center transition-all max-lg:w-full max-lg:gap-1 max-lg:rounded-xl max-lg:p-1.5",
                          active
                            ? "bg-[#d1fe17]/12 ring-1 ring-[#d1fe17]"
                            : "bg-[#101114] ring-1 ring-white/[0.07] hover:ring-white/25",
                        )}
                      >
                        <div className="relative size-10 overflow-hidden rounded-md bg-[#181a1f] max-lg:aspect-[3/4] max-lg:h-auto max-lg:w-full">
                          <CharacterPortrait
                            assetId={char.reference_asset_id}
                            name={char.name}
                            className="text-sm"
                          />
                          {active ? (
                            <span className="absolute right-0.5 top-0.5 grid size-4 place-items-center rounded-full bg-[#d1fe17] text-black shadow">
                              <Check size={10} strokeWidth={3} />
                            </span>
                          ) : null}
                        </div>
                        <span
                          className={cn(
                            "w-full truncate text-[10px] font-medium",
                            active ? "text-[#d1fe17]" : "text-[#c4c7cc]",
                          )}
                        >
                          {char.name}
                        </span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setCreateMode("simple")}
                    className="flex w-[50px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-white/[0.15] bg-[#101114] p-0.5 text-[#9a9ea6] transition-colors hover:border-[#d1fe17]/50 hover:text-[#d1fe17] max-lg:min-h-[120px] max-lg:w-full max-lg:rounded-xl"
                  >
                    <span className="grid size-8 place-items-center rounded-md bg-white/[0.04] max-lg:size-10">
                      <ImagePlus size={15} />
                    </span>
                    <span className="text-[10px] font-medium">
                      {isEn ? "New" : "Nouveau"}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1.5 rounded-lg border border-dashed border-white/[0.12] bg-[#101114] px-2.5 py-2.5 text-center">
                  <p className="text-xs text-[#9a9ea6]">
                    {charactersError ??
                      (isEn
                        ? "No character yet."
                        : "Aucun personnage.")}
                  </p>
                  <div className="flex w-full gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-8 flex-1 gap-1.5 rounded-lg text-xs"
                      onClick={() => setCreateMode("simple")}
                    >
                      <ImagePlus size={12} />
                      {isEn ? "Import" : "Sans IA"}
                    </Button>
                    <Button
                      type="button"
                      variant="brand"
                      size="sm"
                      className="h-8 flex-1 gap-1.5 rounded-lg text-xs"
                      onClick={() => setCreateMode("full")}
                    >
                      <Wand2 size={12} />
                      {isEn ? "With AI" : "Avec IA"}
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {!isSimpleVideo ? (
              <div className={cn("shrink-0 max-lg:flex max-lg:min-h-0 max-lg:flex-1 max-lg:basis-0 max-lg:flex-col max-lg:gap-1.5", mobileStepClass("cast"))}>
                <input
                  ref={musicInputRef}
                  type="file"
                  hidden
                  accept=".mp3,.wav,.m4a,.aac,.ogg,audio/mpeg,audio/wav,audio/mp4,audio/aac,audio/ogg"
                  onChange={(event) => {
                    const chosen = event.target.files?.[0] ?? null;
                    event.target.value = "";
                    if (!chosen) return;
                    void (async () => {
                      if (!musicExtensionOk(chosen)) {
                        setMusicError(
                          isEn
                            ? "Use MP3, WAV, M4A, AAC or OGG."
                            : "Formats acceptés : MP3, WAV, M4A, AAC, OGG.",
                        );
                        return;
                      }
                      if (chosen.size > MAX_MUSIC_BYTES) {
                        setMusicError(isEn ? "Music must be 15 MB or less." : "Taille maximale : 15 Mo.");
                        return;
                      }
                      try {
                        const duration = await readMusicDuration(chosen);
                        if (duration > MAX_MUSIC_SECONDS) {
                          setMusicError(
                            isEn ? "Music must be 10 minutes or less." : "Durée maximale : 10 minutes.",
                          );
                          return;
                        }
                      } catch {
                        setMusicError(
                          isEn ? "Could not read this music file." : "Impossible de lire cette musique.",
                        );
                        return;
                      }
                      setMusicFile(chosen);
                      setMusicError(null);
                    })();
                  }}
                />
                <div className="flex h-9 items-center gap-2 rounded-lg bg-[#14161a] px-2.5 ring-1 ring-white/[0.07] max-lg:hidden">
                  <p className="shrink-0 text-sm font-medium text-white">{t.seriesMusic}</p>
                  <button
                    type="button"
                    onClick={() => musicInputRef.current?.click()}
                    title={
                      isEn
                        ? "Optional · 1 track · MP3, WAV, M4A, AAC, OGG · 15 MB · 10 min max"
                        : "Optionnel · 1 musique · MP3, WAV, M4A, AAC, OGG · 15 Mo · 10 min max"
                    }
                    className="inline-flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md bg-white/[0.05] px-2 text-[11px] text-[#d1fe17] transition-colors hover:bg-white/[0.1]"
                  >
                    <Music size={12} />
                    <span className="truncate">
                      {musicFile
                        ? musicFile.name
                        : isEn
                          ? "Add a file (optional)"
                          : "Ajouter un fichier (optionnel)"}
                    </span>
                  </button>
                  {musicFile ? (
                    <button
                      type="button"
                      aria-label={isEn ? "Remove music" : "Retirer la musique"}
                      onClick={() => {
                        setMusicFile(null);
                        if (musicInputRef.current) musicInputRef.current.value = "";
                      }}
                      className="grid size-6 shrink-0 place-items-center rounded-md text-[#bdbdbd] hover:bg-white/[0.08] hover:text-white"
                    >
                      <X size={12} />
                    </button>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => musicInputRef.current?.click()}
                  className="hidden h-full min-h-0 flex-1 flex-col items-start justify-center gap-1 rounded-xl bg-[#14161a] px-4 text-left ring-1 ring-white/[0.08] max-lg:flex"
                >
                  <span className="flex min-w-0 items-center gap-2 text-base font-semibold text-white">
                    <Music size={16} className="shrink-0 text-[#d1fe17]" />
                    <span className="truncate">
                      {musicFile
                        ? musicFile.name
                        : isEn
                          ? "Add a file (optional)"
                          : "Ajouter un fichier (optionnel)"}
                    </span>
                  </span>
                  <span className="text-sm text-[#8f939c]">
                    {isEn ? "Optional" : "Optionnel"}
                    {" · "}
                    {isEn
                      ? "MP3, WAV, M4A, AAC, OGG · 15 MB · 10 min"
                      : "MP3, WAV, M4A, AAC, OGG · 15 Mo · 10 min"}
                  </span>
                </button>
                {musicFile ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMusicFile(null);
                      if (musicInputRef.current) musicInputRef.current.value = "";
                    }}
                    className="hidden h-11 shrink-0 rounded-xl bg-[#15171b] text-sm text-[#c7c9ce] ring-1 ring-white/[0.08] max-lg:block"
                  >
                    {isEn ? "Remove file" : "Retirer le fichier"}
                  </button>
                ) : null}
                {musicError ? <p className="mt-1 text-[11px] text-[#fa0019]">{musicError}</p> : null}
              </div>
            ) : null}

            {/* 3. Video Model */}
            <div className={cn("shrink-0 space-y-1 max-lg:flex max-lg:min-h-0 max-lg:flex-1 max-lg:flex-col", mobileStepClass("video"))}>
              <Label htmlFor="video-model" className="text-xs font-medium uppercase tracking-wider text-[#9a9ea6] max-lg:sr-only">
                {t.videoModel}
              </Label>
              <div className="hidden max-lg:grid max-lg:h-full max-lg:min-h-0 max-lg:flex-1 max-lg:grid-cols-2 max-lg:grid-rows-5 max-lg:gap-1.5 max-lg:overflow-hidden">
                {MODELS.map((item, index) => {
                  const active = item.id === modelId;
                  const lastOdd = index === MODELS.length - 1 && MODELS.length % 2 === 1;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectModel(item.id)}
                      className={cn(
                        "flex h-full min-h-0 flex-col items-start justify-center gap-1 overflow-hidden rounded-xl px-3 py-2 text-left ring-1 ring-inset transition-colors",
                        lastOdd && "col-span-2",
                        active
                          ? "bg-[#d1fe17] text-black ring-[#d1fe17]"
                          : "bg-[#15171b] text-white ring-white/[0.08]",
                      )}
                    >
                      <span className="flex w-full items-center gap-2">
                        <PipelineModelMark model={item} className="size-7 shrink-0 rounded-md" />
                        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{item.name}</span>
                      </span>
                      <span className={cn("text-[11px]", active ? "text-black/70" : "text-[#8f939c]")}>
                        {videoResolutions(item.id).join(" · ")}
                      </span>
                      <QualityDots value={item.quality} inverted={active} />
                    </button>
                  );
                })}
              </div>
              <Select value={modelId} onValueChange={(value) => selectModel(value as ModelId)}>
                <SelectTrigger
                  id="video-model"
                  aria-label={t.videoModel}
                  className="h-9 w-full rounded-lg border-white/[0.08] bg-[#15171b] max-lg:hidden"
                >
                  <SelectValue>
                    <span className="flex min-w-0 flex-1 items-center justify-between gap-2 pr-1">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <PipelineModelMark model={selectedModel} className="size-6 shrink-0 rounded-md" />
                        <span className="truncate text-sm font-medium text-white">
                          {selectedModel.name}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-[#b4b7bd]">
                        {selectedModel.cost} cr
                      </span>
                    </span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  align="start"
                  className="w-[var(--radix-select-trigger-width)] border-white/10 bg-[#16181c]"
                >
                  <SelectGroup>
                    {MODELS.map((item) => (
                      <SelectItem key={item.id} value={item.id} className="py-2">
                        <span className="flex w-full items-center gap-2.5">
                          <PipelineModelMark model={item} className="size-6 shrink-0 rounded-md" />
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="flex items-center justify-between gap-2">
                              <span className="truncate text-sm text-white">{item.name}</span>
                              <span className="font-mono text-[10px] text-[#8f939c]">
                                {item.cost} cr
                              </span>
                            </span>
                            <span className="line-clamp-1 text-[11px] text-[#82868f]">
                              {isEn ? item.hintEn : item.hintFr}
                            </span>
                            <QualityDots value={item.quality} />
                          </span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <div className="hidden items-center gap-2 lg:flex">
                <QualityDots value={selectedModel.quality} />
              </div>
            </div>

            {!isSimpleVideo ? (
              <div className={cn("shrink-0 space-y-1 max-lg:flex max-lg:min-h-0 max-lg:flex-1 max-lg:flex-col", mobileStepClass("image"))}>
                <Label htmlFor="video-image-model" className="text-xs font-medium uppercase tracking-wider text-[#9a9ea6] max-lg:sr-only">
                  {t.seriesPhotoModel}
                </Label>
                <div className="hidden max-lg:grid max-lg:h-full max-lg:min-h-0 max-lg:flex-1 max-lg:grid-cols-2 max-lg:grid-rows-3 max-lg:gap-1.5 max-lg:overflow-hidden">
                  {PIPELINE_MODELS.image.map((item, index) => {
                    const active = item.id === imageModelId;
                    const lastOdd = index === PIPELINE_MODELS.image.length - 1 && PIPELINE_MODELS.image.length % 2 === 1;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setImageModelId(item.id)}
                        className={cn(
                          "flex h-full min-h-0 flex-col items-start justify-center gap-1 overflow-hidden rounded-xl px-3 py-2 text-left ring-1 ring-inset transition-colors",
                          lastOdd && "col-span-2",
                          active
                            ? "bg-[#d1fe17] text-black ring-[#d1fe17]"
                            : "bg-[#15171b] text-white ring-white/[0.08]",
                        )}
                      >
                        <span className="flex w-full items-center gap-2">
                          <PipelineModelMark model={item} className="size-7 shrink-0 rounded-md" />
                          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{item.name}</span>
                        </span>
                        <span className={cn("line-clamp-1 text-[11px]", active ? "text-black/70" : "text-[#8f939c]")}>
                          {isEn ? item.hintEn : item.hintFr}
                        </span>
                        <QualityDots value={item.quality} inverted={active} />
                      </button>
                    );
                  })}
                </div>
                <Select value={imageModelId} onValueChange={setImageModelId}>
                  <SelectTrigger
                    id="video-image-model"
                    aria-label={t.seriesPhotoModel}
                    className="h-9 w-full rounded-lg border-white/[0.08] bg-[#15171b] max-lg:hidden"
                  >
                    <SelectValue>
                      <span className="flex min-w-0 flex-1 items-center justify-between gap-2 pr-1">
                        <span className="flex min-w-0 items-center gap-2.5">
                          <PipelineModelMark model={selectedImageModel} className="size-6 shrink-0 rounded-md" />
                          <span className="truncate text-sm font-medium text-white">
                            {selectedImageModel.name}
                          </span>
                        </span>
                        <span className="shrink-0 rounded-full bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-[#b4b7bd]">
                          {selectedImageModel.cost} cr
                        </span>
                      </span>
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    align="start"
                    className="w-[var(--radix-select-trigger-width)] border-white/10 bg-[#16181c]"
                  >
                    <SelectGroup>
                      {PIPELINE_MODELS.image.map((item) => (
                        <SelectItem key={item.id} value={item.id} className="py-2">
                          <span className="flex w-full items-center gap-2.5">
                            <PipelineModelMark model={item} className="size-6 shrink-0 rounded-md" />
                            <span className="flex min-w-0 flex-1 flex-col">
                              <span className="flex items-center justify-between gap-2">
                                <span className="truncate text-sm text-white">{item.name}</span>
                                <span className="font-mono text-[10px] text-[#8f939c]">{item.cost} cr</span>
                              </span>
                              <span className="line-clamp-1 text-[11px] text-[#82868f]">
                                {isEn ? item.hintEn : item.hintFr}
                              </span>
                              <QualityDots value={item.quality} />
                            </span>
                          </span>
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <div className="hidden items-center gap-2 lg:flex">
                  <QualityDots value={selectedImageModel.quality} />
                </div>
              </div>
            ) : null}

            {/* 4. Format / Duration / Quality segmented controls */}
            <div className={cn("shrink-0 space-y-1.5 max-lg:flex max-lg:min-h-0 max-lg:flex-1 max-lg:flex-col max-lg:gap-2 max-lg:overflow-hidden", currentMobileStep === "format" ? "" : "max-lg:hidden")}>
              <div className="space-y-1 max-lg:flex max-lg:min-h-0 max-lg:flex-[3] max-lg:flex-col">
                <Label className="text-xs font-medium uppercase tracking-wider text-[#9a9ea6]">
                  {t.aspectRatio}
                </Label>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#15171b] p-1 ring-1 ring-white/[0.07] max-lg:min-h-0 max-lg:flex-1 max-lg:gap-1.5 max-lg:bg-transparent max-lg:p-0 max-lg:ring-0">
                  {ASPECTS.map((value) => {
                    const active = aspect === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setAspect(value)}
                        className={cn(
                          "flex h-8 items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-all max-lg:h-full max-lg:min-h-0 max-lg:rounded-xl max-lg:text-base",
                          active
                            ? "bg-[#d1fe17] text-black shadow-sm"
                            : "text-[#aeb1b7] hover:bg-white/[0.05] hover:text-white max-lg:bg-[#15171b] max-lg:ring-1 max-lg:ring-white/[0.08]",
                        )}
                      >
                        <AspectGlyph aspect={value} />
                        <span>{value}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1 max-lg:flex max-lg:min-h-0 max-lg:flex-[3] max-lg:flex-col">
                <Label className="text-xs font-medium uppercase tracking-wider text-[#9a9ea6]">
                  {t.duration}
                </Label>
                <div className="grid grid-cols-5 gap-1 rounded-xl bg-[#15171b] p-1 ring-1 ring-white/[0.07] max-lg:min-h-0 max-lg:flex-1 max-lg:gap-1.5 max-lg:bg-transparent max-lg:p-0 max-lg:ring-0">
                  {DURATIONS.map((value) => {
                    const active = duration === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setDuration(value)}
                        className={cn(
                          "h-8 rounded-md text-xs font-medium transition-all max-lg:h-full max-lg:min-h-0 max-lg:rounded-xl max-lg:text-sm",
                          active
                            ? "bg-white text-black"
                            : "text-[#aeb1b7] hover:bg-white/[0.05] hover:text-white max-lg:bg-[#15171b] max-lg:ring-1 max-lg:ring-white/[0.08]",
                        )}
                      >
                        {value}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1 max-lg:flex max-lg:min-h-0 max-lg:flex-[3] max-lg:flex-col">
                <Label className="text-xs font-medium uppercase tracking-wider text-[#9a9ea6]">
                  {t.quality}
                </Label>
                <div
                  className={cn(
                    "grid gap-1 rounded-xl bg-[#15171b] p-1 ring-1 ring-white/[0.07] max-lg:min-h-0 max-lg:flex-1 max-lg:gap-1.5 max-lg:bg-transparent max-lg:p-0 max-lg:ring-0",
                    availableQualities.length === 3
                      ? "grid-cols-3"
                      : availableQualities.length === 2
                        ? "grid-cols-2"
                        : "grid-cols-1",
                  )}
                >
                  {availableQualities.map((value) => {
                    const active = quality === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setQuality(value)}
                        className={cn(
                          "h-8 rounded-md text-xs font-medium transition-all max-lg:h-full max-lg:min-h-0 max-lg:rounded-xl max-lg:text-base",
                          active
                            ? "bg-white text-black"
                            : "text-[#aeb1b7] hover:bg-white/[0.05] hover:text-white max-lg:bg-[#15171b] max-lg:ring-1 max-lg:ring-white/[0.08]",
                        )}
                      >
                        {value}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 5. Compact Visual Theme dropdown */}
            {!isSimpleVideo ? (
            <div className={cn("shrink-0 space-y-1 max-lg:flex max-lg:min-h-0 max-lg:flex-1 max-lg:flex-col", mobileStepClass("theme"))}>
              <Label htmlFor="video-theme" className="text-xs font-medium uppercase tracking-wider text-[#9a9ea6] max-lg:sr-only">
                {isEn ? "Visual theme" : "Thème visuel"}
              </Label>
              <div className="hidden max-lg:grid max-lg:h-full max-lg:min-h-0 max-lg:flex-1 max-lg:grid-cols-2 max-lg:grid-rows-6 max-lg:gap-1.5 max-lg:overflow-hidden">
                {SERIES_VIDEO_THEMES.map((item, index) => {
                  const active = item.id === theme;
                  const lastOdd = index === SERIES_VIDEO_THEMES.length - 1 && SERIES_VIDEO_THEMES.length % 2 === 1;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTheme(item.id);
                        storeTheme(item.id);
                      }}
                      className={cn(
                        "relative isolate h-full min-h-0 overflow-hidden rounded-xl text-left",
                        lastOdd && "col-span-2",
                        active
                          ? "border-[3px] border-[#d1fe17] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.65)]"
                          : "border-2 border-white/10",
                      )}
                    >
                      <Image
                        src={THEME_IMAGES[item.id]}
                        alt=""
                        fill
                        quality={75}
                        sizes={lastOdd ? "100vw" : "50vw"}
                        className="object-cover"
                      />
                      {active ? (
                        <span className="absolute right-1.5 top-1.5 z-10 grid size-5 place-items-center rounded-full bg-[#d1fe17] text-black shadow">
                          <Check size={12} strokeWidth={3} />
                        </span>
                      ) : null}
                      <span className="absolute inset-x-0 bottom-0 line-clamp-2 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-2 pb-1.5 pt-5 text-[13px] font-semibold leading-tight text-white">
                        {item.name}
                      </span>
                    </button>
                  );
                })}
              </div>
              <Select
                value={theme}
                onValueChange={(value) => {
                  const id = value as ThemeId;
                  setTheme(id);
                  storeTheme(id);
                }}
              >
                <SelectTrigger
                  id="video-theme"
                  className="h-9 w-full rounded-lg border-white/[0.08] bg-[#15171b] max-lg:hidden"
                >
                  <SelectValue>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="relative size-6 shrink-0 overflow-hidden rounded-md ring-1 ring-white/10">
                        <Image
                          src={THEME_IMAGES[activeTheme.id]}
                          alt=""
                          fill
                          quality={75}
                          sizes="48px"
                          className="object-cover"
                        />
                      </span>
                      <span className="truncate text-sm font-medium text-white">
                        {activeTheme.name}
                      </span>
                    </span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  align="start"
                  className="max-h-64 w-[var(--radix-select-trigger-width)] border-white/10 bg-[#16181c]"
                >
                  <SelectGroup>
                    {SERIES_VIDEO_THEMES.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        <span className="flex items-center gap-2.5">
                          <span className="relative size-6 shrink-0 overflow-hidden rounded-md">
                            <Image
                              src={THEME_IMAGES[item.id]}
                              alt=""
                              fill
                              quality={75}
                              sizes="48px"
                              className="object-cover"
                            />
                          </span>
                          <span className="truncate text-sm">{item.name}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            ) : null}

            <div className={cn("flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto lg:hidden", currentMobileStep !== "review" && "hidden")}>
              <div className="rounded-xl bg-[#14161a] p-3 ring-1 ring-white/[0.07]">
                <p className="text-[11px] uppercase tracking-wider text-[#8f939c]">{t.prompt}</p>
                <p className="mt-1 text-sm leading-relaxed text-white">{prompt.trim()}</p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-[#c4c7cc]">
                <div className="rounded-lg bg-[#14161a] px-3 py-2 ring-1 ring-white/[0.07]">{selectedModel.name}</div>
                <div className="rounded-lg bg-[#14161a] px-3 py-2 ring-1 ring-white/[0.07]">{aspect} · {duration} · {quality}</div>
                {selectedCharacters.length > 0 ? (
                  <div className="col-span-2 rounded-lg bg-[#14161a] px-3 py-2 ring-1 ring-white/[0.07]">
                    {selectedCharacters.map((char) => char.name).join(", ")}
                  </div>
                ) : null}
                {!isSimpleVideo ? (
                  <div className="col-span-2 rounded-lg bg-[#14161a] px-3 py-2 ring-1 ring-white/[0.07]">
                    {activeTheme.name} · {selectedImageModel.name} · {musicFile?.name ?? (isEn ? "No music file" : "Sans fichier musique")}
                  </div>
                ) : null}
                {isSimpleVideo && photoFile ? (
                  <div className="col-span-2 rounded-lg bg-[#14161a] px-3 py-2 ring-1 ring-white/[0.07]">{photoFile.name}</div>
                ) : null}
              </div>
            </div>
          </div>

          {/* Pinned generate CTA footer */}
          <div className="shrink-0 border-t border-white/[0.06] bg-[#0f1013]/95 px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:px-4">
            <div className="mb-1.5 hidden items-center justify-between text-[11px] text-[#8f939c] lg:flex">
              <span className="truncate">
                {selectedModel.name} · {aspect} · {duration}
                {selectedCharacters.length > 0
                  ? ` · ${selectedCharacters.length} ${isEn ? "cast" : "perso."}`
                  : ""}
                {isSimpleVideo && photoFile ? (isEn ? " · photo" : " · photo") : ""}
                {!isSimpleVideo && musicFile ? ` · ${musicFile.name}` : ""}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[#c6c8ce]">
                <Coins size={12} className="text-[#d1fe17]" />
                24
              </span>
            </div>
            <Button
              variant="brand"
              className="hidden h-10 w-full rounded-lg text-sm font-semibold lg:inline-flex"
              disabled={!canGenerate}
              onClick={generate}
            >
              <Sparkles size={15} />
              {t.generate}
            </Button>
            <div className="flex gap-2 lg:hidden">
              {safeMobileStep > 0 ? (
                <Button
                  type="button"
                  variant="secondary"
                  className="h-10 flex-1 rounded-lg"
                  onClick={() => setMobileStep((step) => Math.max(0, step - 1))}
                >
                  {t.videoStepBack}
                </Button>
              ) : null}
              {currentMobileStep !== "review" ? (
                <Button
                  type="button"
                  variant="brand"
                  className="h-10 flex-1 rounded-lg"
                  disabled={currentMobileStep === "idea" && !canGenerate}
                  onClick={() => setMobileStep((step) => Math.min(mobileSteps.length - 1, step + 1))}
                >
                  {t.videoStepNext}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="brand"
                  className="h-10 flex-1 rounded-lg"
                  disabled={!canGenerate}
                  onClick={generate}
                >
                  <Sparkles size={15} />
                  {t.generate}
                </Button>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Character Picker Modal */}
      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="flex max-h-[calc(100vh-1.5rem)] flex-col gap-0 overflow-hidden border-white/10 bg-[#14161a] p-0 text-white supports-[height:100dvh]:max-h-[calc(100dvh-1.5rem)] sm:max-w-xl">
          <DialogHeader className="shrink-0 border-b border-white/[0.08] px-4 py-3.5 text-left sm:px-5">
            <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Users size={17} className="text-[#d1fe17]" />
              {isEn ? "Select characters" : "Choisir vos personnages"}
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm">
              {isEn
                ? "Pick a character or create a new one for this video."
                : "Sélectionnez un personnage ou ajoutez-en un nouveau pour cette vidéo."}
            </DialogDescription>
          </DialogHeader>

          <div className="shrink-0 border-b border-white/[0.06] px-3 py-2 sm:px-4">
            <div className="relative">
              <Search
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#7f838b]"
              />
              <Input
                value={pickerSearch}
                onChange={(event) => setPickerSearch(event.target.value)}
                placeholder={isEn ? "Search your cast..." : "Rechercher un personnage..."}
                className="h-9 rounded-xl border-white/[0.08] bg-[#0e1013] pl-9 text-[16px] focus-visible:border-[#d1fe17]/50 focus-visible:ring-1 focus-visible:ring-[#d1fe17]/40 sm:text-sm"
              />
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-4">
            {filteredPickerCharacters.length > 0 ? (
              <div className="grid grid-cols-3 gap-2">
                {filteredPickerCharacters.map((char) => {
                  const active = selectedCharacterIds.includes(char.id);
                  const isUpload = char.appearance?.source === "upload";
                  const charTheme = characterThemeLabel(char);
                  return (
                    <button
                      key={char.id}
                      type="button"
                      onClick={() => toggleCharacter(char.id)}
                      className={cn(
                        "group relative aspect-[3/4] overflow-hidden rounded-xl bg-[#101114] text-left transition-all",
                        active
                          ? "ring-2 ring-[#d1fe17] ring-offset-2 ring-offset-[#14161a]"
                          : "ring-1 ring-white/[0.08] hover:ring-white/25",
                      )}
                    >
                      <CharacterPortrait
                        assetId={char.reference_asset_id}
                        name={char.name}
                        className="text-3xl transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <div className="absolute inset-x-0 top-0 flex items-center justify-between p-2">
                        <span className="rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white/90 backdrop-blur-md">
                          {isUpload ? "Photo" : "IA"}
                        </span>
                        <span
                          className={cn(
                            "grid size-6 place-items-center rounded-full transition-colors",
                            active
                              ? "bg-[#d1fe17] text-black shadow"
                              : "bg-black/45 text-transparent ring-1 ring-white/30",
                          )}
                        >
                          <Check size={13} strokeWidth={3} />
                        </span>
                      </div>
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-2.5 pt-8">
                        <p className="truncate text-sm font-semibold text-white">{char.name}</p>
                        {charTheme ? (
                          <p className="truncate text-[10px] text-white/70">{charTheme}</p>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <Users size={24} className="text-[#6f737c]" />
                <p className="mt-2 text-sm text-[#a0a3a8]">
                  {isEn ? "No matching character." : "Aucun personnage trouvé."}
                </p>
              </div>
            )}
          </div>

          <DialogFooter className="m-0 flex-col gap-2 rounded-b-xl border-t border-white/[0.08] bg-[#14161a] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="flex w-full gap-2 sm:w-auto">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-9 flex-1 gap-1.5 rounded-xl text-xs sm:flex-initial"
                onClick={() => setCreateMode("simple")}
              >
                <ImagePlus size={13} />
                {isEn ? "Without AI" : "Ajouter sans IA"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 flex-1 gap-1.5 rounded-xl border-white/15 text-xs text-white sm:flex-initial"
                onClick={() => setCreateMode("full")}
              >
                <Wand2 size={13} />
                {isEn ? "With AI" : "Créer avec IA"}
              </Button>
            </div>
            <Button
              type="button"
              variant="brand"
              size="sm"
              className="h-9 w-full rounded-xl px-4 text-xs font-semibold sm:w-auto"
              onClick={() => setPickerOpen(false)}
            >
              {isEn
                ? `Done (${selectedCharacters.length})`
                : `Valider (${selectedCharacters.length})`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Inline character creation / import (reuses existing dialog) */}
      <CharacterCreateDialog
        open={createMode !== null}
        onOpenChange={(open) => {
          if (!open) setCreateMode(null);
        }}
        mode={createMode ?? "full"}
        onCreate={handleCreateCharacter}
      />
    </div>
  );
}
