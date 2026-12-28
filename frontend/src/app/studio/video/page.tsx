"use client";

import Image from "next/image";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Film,
  ImagePlus,
  Music,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Star,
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
import { clearVideoPhoto, writeVideoPhotoRaw } from "@/lib/videoPhoto";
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
const PROJECT_RESERVATION_CREDITS = 24;

type ModelId = (typeof MODELS)[number]["id"];
type AspectId = (typeof ASPECTS)[number];
type DurationId = (typeof DURATIONS)[number];
type QualityId = VideoResolution;

const ASPECT_TO_FORMAT: Record<AspectId, "horizontal" | "vertical" | "square"> = {
  "16:9": "horizontal",
  "9:16": "vertical",
  "1:1": "square",
};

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
    label: "Choix difficile",
    text: "Un personnage doit faire un choix difficile avant la fin de la nuit, avec une ambiance visuelle cohérente et une émotion lisible.",
  },
  {
    label: "Lieu mystérieux",
    text: "Un voyageur découvre un lieu mystérieux au lever du jour, la caméra révèle progressivement un détail inattendu.",
  },
  {
    label: "Rencontre",
    text: "Deux personnages se rencontrent pour la première fois dans un lieu calme, un geste discret change le ton de la scène.",
  },
];

const QUICK_PROMPTS_EN = [
  {
    label: "Hard choice",
    text: "A character must make a difficult choice before the night ends, with a coherent visual mood and a clear emotional beat.",
  },
  {
    label: "Mysterious place",
    text: "A traveler discovers a mysterious place at sunrise as the camera gradually reveals an unexpected detail.",
  },
  {
    label: "First meeting",
    text: "Two characters meet for the first time in a quiet place, and one small gesture changes the mood of the scene.",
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

const INTELLIGENCE_LEVELS: Record<number, { fr: string; en: string }> = {
  5: { fr: "Maximale", en: "Highest" },
  4: { fr: "Élevée", en: "High" },
  3: { fr: "Standard", en: "Standard" },
  2: { fr: "Modérée", en: "Moderate" },
  1: { fr: "Basique", en: "Basic" },
};

function intelligenceLevel(value: number, isEn: boolean) {
  const key = Math.min(5, Math.max(1, Math.round(value)));
  return isEn ? INTELLIGENCE_LEVELS[key].en : INTELLIGENCE_LEVELS[key].fr;
}

function IntelligenceMark({
  value,
  isEn,
  showLevel = false,
  className,
}: {
  value: number;
  isEn: boolean;
  showLevel?: boolean;
  className?: string;
}) {
  const level = intelligenceLevel(value, isEn);
  const label = isEn ? `Intelligence: ${level}` : `Intelligence : ${level}`;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-[#1c1c19]/[0.05] px-1.5 py-0.5 text-[10px] font-medium leading-none text-[#4f544d] ring-1 ring-inset ring-[#1c1c19]/[0.06] dark:bg-white/[0.06] dark:text-[#c2c7bf] dark:ring-white/[0.06]",
        className,
      )}
    >
      <Star
        size={10}
        strokeWidth={1.5}
        aria-hidden="true"
        className="size-2.5 shrink-0 fill-[#d1fe17] text-[#d1fe17]"
      />
      {showLevel ? <span>{level}</span> : null}
    </span>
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
  const [charactersReloadKey, setCharactersReloadKey] = useState(0);
  const [selectedCharacterIds, setSelectedCharacterIds] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");
  const [createMode, setCreateMode] = useState<"full" | "simple" | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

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
    apiWhenReady<Character[]>("/v1/characters", 4)
      .then((rows) => {
        if (active) setCharacters(rows ?? []);
      })
      .catch(() => {
        if (active) {
          setCharactersError(
            isEn ? "Couldn’t load your characters." : "Impossible de charger vos personnages.",
          );
        }
      })
      .finally(() => {
        if (active) setCharactersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isEn, charactersReloadKey]);

  function reloadCharacters() {
    setCharactersReloadKey((key) => key + 1);
  }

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
        await writeVideoPhotoRaw(
          JSON.stringify({ base64: image.base64, mime: image.mime, name: photoFile.name }),
        );
        params.set("photo", "1");
      } else {
        await clearVideoPhoto();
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

  function renderShotFrame(mode: "desktop" | "mobile") {
    return (
      <div
        className={cn(
          "relative mx-auto flex items-center justify-center overflow-hidden rounded-2xl bg-[#111316] ring-1 ring-white/10",
          mode === "desktop" && aspect === "9:16" && "h-[420px] w-[236px] xl:h-[460px] xl:w-[258px]",
          mode === "desktop" && aspect === "1:1" && "size-[340px] xl:size-[380px]",
          mode === "desktop" && aspect === "16:9" && "h-[280px] w-[498px] xl:h-[315px] xl:w-[560px]",
          mode === "mobile" && aspect === "16:9" && "aspect-video w-full max-w-[320px]",
          mode === "mobile" && aspect === "1:1" && "aspect-square w-full max-w-[180px]",
          mode === "mobile" && aspect === "9:16" && "aspect-[9/16] h-[180px] w-auto",
        )}
      >
        {isSimpleVideo && photoPreview ? (
          <img src={photoPreview} alt="" className="absolute inset-0 size-full object-cover opacity-65" />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-[#090a0c]/80 via-[#090a0c]/25 to-[#090a0c]/10" />
        <div className="relative z-10 flex max-w-sm flex-col items-center gap-3 px-6 text-center">
          <span className="grid size-10 place-items-center rounded-xl bg-white/[0.08] text-white/75 ring-1 ring-white/10">
            <Film size={18} strokeWidth={1.7} />
          </span>
          {isSimpleVideo && photoPreview ? (
            <span className="rounded-full bg-black/45 px-2.5 py-1 text-[11px] text-white/85 ring-1 ring-white/10">
              {isEn ? "Reference image" : "Image de référence"}
            </span>
          ) : (
            <>
              <p className="text-sm font-medium text-white">
                {isSimpleVideo
                  ? isEn
                    ? "Your clip preview will appear here."
                    : "L’aperçu du clip apparaîtra ici."
                  : isEn
                    ? "Your generated production will appear here."
                    : "Votre production générée apparaîtra ici."}
              </p>
              {!isSimpleVideo ? (
                <p className="text-xs leading-relaxed text-white/60">
                  {isEn
                    ? "The script, storyboard, scenes, voice and subtitles are created after you start."
                    : "Le script, le storyboard, les scènes, la voix et les sous-titres seront créés au lancement."}
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="zy-video-studio flex h-full min-h-0 flex-col overflow-hidden bg-[#ffffff]">
      {/* Compact studio top bar */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[#1c1c19]/[0.06] bg-[#ffffff]/95 px-3 py-1.5 backdrop-blur-md md:px-4">
        <Tabs
          value={videoMode}
          onValueChange={(value) => {
            if (value === "full" || value === "simple") {
              setVideoMode(value);
              setMobileStep(0);
            }
          }}
        >
          <TabsList className="h-8 bg-[#f6f7f2]">
            <TabsTrigger value="full" className="px-2 text-[11px] sm:px-2.5 sm:text-xs">
              {t.videoModeFull}
            </TabsTrigger>
            <TabsTrigger value="simple" className="px-2 text-[11px] sm:px-2.5 sm:text-xs">
              {t.videoModeSimple}
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <p className="hidden min-w-0 truncate text-xs text-[#6b6c66] sm:block">
          {isSimpleVideo
            ? isEn
              ? "One video clip · optional reference image"
              : "Un clip vidéo · image de référence facultative"
            : isEn
              ? "Script · storyboard · scenes · voice · subtitles"
              : "Script · storyboard · scènes · voix · sous-titres"}
        </p>
      </header>

      {/* Main split workspace: stage + inspector */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:grid lg:grid-cols-[minmax(0,1fr)_404px] xl:grid-cols-[minmax(0,1fr)_420px]">
        {/* Mobile / tablet inline preview stage */}
        <section
          className={cn(
            "shrink-0 border-b border-[#1c1c19]/[0.06] bg-[#ffffff] px-3 py-2 lg:hidden",
            currentMobileStep !== "review" && "hidden",
          )}
        >
          {renderShotFrame("mobile")}
        </section>

        {/* Calm output stage. The generated storyboard and media appear here after start. */}
        <section className="relative hidden min-h-0 items-center justify-center overflow-hidden bg-[#ffffff] px-8 py-8 lg:flex">
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              backgroundColor: "var(--zy-canvas-bg)",
              backgroundImage: "radial-gradient(var(--zy-canvas-dot) 1px, transparent 1px)",
              backgroundSize: "24px 24px",
            }}
          />
          <div className="relative z-10 w-full max-w-[760px]">
            <p className="mb-3 text-center text-xs font-medium text-[#6b6c66]">
              {isEn ? "Output preview" : "Aperçu de sortie"}
            </p>
            {renderShotFrame("desktop")}
          </div>
        </section>

        {/* Right studio inspector */}
        <aside className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#ffffff] lg:border-l lg:border-[#1c1c19]/[0.06]">
          <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden px-3 py-2.5 sm:px-4 lg:overflow-y-auto lg:pb-2.5">
            <div className="shrink-0 lg:hidden">
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-[#6b6c66]">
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
                      index <= safeMobileStep ? "bg-[#d1fe17]" : "bg-[#1c1c19]/10",
                    )}
                  />
                ))}
              </div>
            </div>
            {/* 1. Prompt */}
            <div className={cn("relative z-0 flex min-h-0 flex-col gap-2 lg:flex-1 lg:basis-0", mobileStepClass("idea"))}>
              <Label htmlFor="video-prompt" className="text-xs font-medium uppercase tracking-wider text-[#6b6c66]">
                  {t.prompt}
              </Label>
              <Textarea
                id="video-prompt"
                ref={promptRef}
                className="field-sizing-fixed min-h-[84px] w-full resize-y overflow-y-auto rounded-xl border-[#1c1c19]/[0.08] bg-[#f3f4ef] text-[16px] leading-snug text-[#1c1c19] placeholder:text-[#86877f] focus-visible:border-[#0b83e6] sm:text-sm lg:min-h-[92px] lg:flex-1"
                placeholder={t.videoPrompt}
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
              />
              {!canGenerate ? (
                <p className="text-[11px] leading-4 text-[#6b6c66]">{t.videoPromptHint}</p>
              ) : null}
              {!prompt.trim() ? (
                <div className="-mx-0.5 flex shrink-0 flex-nowrap gap-1 overflow-x-auto px-0.5 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {quickPrompts.map((idea) => (
                    <button
                      key={idea.label}
                      type="button"
                      onClick={() => setPrompt(idea.text)}
                      className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-[#1c1c19]/[0.05] px-2.5 py-1 text-[11px] text-[#3f403b] ring-1 ring-[#1c1c19]/[0.07] transition-colors hover:bg-[#1c1c19]/[0.1] hover:text-[#1c1c19]"
                    >
                      {idea.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            {isSimpleVideo ? (
              <div className={cn("shrink-0 space-y-1", mobileStepClass("idea"))}>
                <Label htmlFor="video-photo" className="text-xs font-medium uppercase tracking-wider text-[#6b6c66]">
                  {isEn ? "Reference image" : "Image de référence"}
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
                  <div className="flex items-center gap-2.5 rounded-xl bg-[#ffffff] p-2 ring-1 ring-[#1c1c19]/[0.12]">
                    <img src={photoPreview} alt="" className="size-12 shrink-0 rounded-lg object-cover" />
                    <span className="min-w-0 flex-1 truncate text-xs text-[#55564f]">{photoFile?.name}</span>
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
                      className="grid size-7 place-items-center rounded-md bg-[#1c1c19]/[0.06] text-[#55564f] transition-colors hover:bg-[#1c1c19]/[0.12] hover:text-[#1c1c19]"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="flex h-9 w-full items-center gap-2 rounded-lg border border-dashed border-[#1c1c19]/[0.16] bg-[#ffffff] px-2.5 text-left outline-none transition-colors hover:border-[#1c1c19]/35 hover:bg-[#1c1c19]/[0.03]"
                  >
                    <span className="grid size-7 place-items-center rounded-lg bg-[#1c1c19]/[0.05] text-[#6b6c66]">
                      <ImagePlus size={15} />
                    </span>
                    <span className="text-sm font-medium text-[#1c1c19]">
                      {isEn ? "Upload a photo" : "Importer une photo"}
                    </span>
                    <span className="ml-auto text-[10px] text-[#6b6c66]">PNG, JPG</span>
                  </button>
                )}
                {photoError ? <p className="text-xs text-[#d3182a]">{photoError}</p> : null}
              </div>
            ) : null}

            <div
              className={cn(
                "max-lg:flex max-lg:min-h-0 max-lg:flex-1 max-lg:basis-0 max-lg:flex-col max-lg:gap-1.5",
                !isSimpleVideo && "lg:grid lg:grid-cols-2 lg:items-stretch lg:gap-2",
              )}
            >
              {/* 2. Account Characters Casting */}
              <div
                className={cn(
                  "relative z-10 flex min-w-0 shrink-0 flex-col gap-1.5 rounded-xl bg-[#f6f7f2] p-2 ring-1 ring-[#1c1c19]/[0.07] max-lg:min-h-0 max-lg:flex-1 max-lg:overflow-hidden",
                  mobileStepClass("cast"),
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-[11px] font-medium tracking-wide text-[#6b6c66] uppercase">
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
                    className="h-7 shrink-0 gap-1 rounded-lg px-2 text-xs text-[#55564f] hover:bg-[#1c1c19]/[0.05] hover:text-[#1c1c19]"
                    onClick={() => setPickerOpen(true)}
                  >
                    <Plus size={12} />
                    {isEn ? "Browse" : "Gérer"}
                  </Button>
                </div>

                {/* Inline quick-toggle strip of account characters */}
                {charactersLoading ? (
                  <div className="flex flex-1 gap-1.5 overflow-hidden">
                    {[0, 1, 2, 3].map((i) => (
                      <div
                        key={i}
                        className="h-[58px] w-[50px] shrink-0 animate-pulse rounded-lg bg-[#1c1c19]/[0.05] motion-reduce:animate-none max-lg:h-auto max-lg:min-h-[110px] max-lg:w-full"
                      />
                    ))}
                  </div>
                ) : characters.length > 0 ? (
                  <div className="flex flex-1 gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] max-lg:grid max-lg:min-h-0 max-lg:grid-cols-3 max-lg:content-start max-lg:gap-2 max-lg:overflow-x-hidden max-lg:overflow-y-auto max-lg:pb-0 [&::-webkit-scrollbar]:hidden">
                    {characters.map((char) => {
                      const active = selectedCharacterIds.includes(char.id);
                      return (
                        <button
                          key={char.id}
                          type="button"
                          onClick={() => toggleCharacter(char.id)}
                          className={cn(
                            "group relative flex w-[50px] shrink-0 flex-col items-center gap-0.5 rounded-lg p-0.5 text-center hf-motion max-lg:w-full max-lg:gap-1 max-lg:rounded-xl max-lg:p-1.5",
                            active
                              ? "bg-[#1c1c19]/[0.08] ring-1 ring-[#1c1c19]/25"
                              : "bg-[#ffffff] ring-1 ring-[#1c1c19]/[0.07] hover:ring-[#1c1c19]/25",
                          )}
                        >
                          <div className="relative size-10 overflow-hidden rounded-md bg-[#f3f4ef] max-lg:aspect-[3/4] max-lg:h-auto max-lg:w-full">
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
                              active ? "text-[#1c1c19]" : "text-[#3f403b]",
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
                      className="flex w-[50px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-[#1c1c19]/[0.15] bg-[#ffffff] p-0.5 text-[#6b6c66] transition-colors hover:border-[#1c1c19]/35 hover:text-[#3f5a06] max-lg:min-h-[120px] max-lg:w-full max-lg:rounded-xl"
                    >
                      <span className="grid size-8 place-items-center rounded-md bg-[#1c1c19]/[0.04] max-lg:size-10">
                        <ImagePlus size={15} />
                      </span>
                      <span className="text-[10px] font-medium">
                        {isEn ? "New" : "Nouveau"}
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[#1c1c19]/[0.12] bg-[#ffffff] px-2.5 py-2.5 text-center">
                    <p className="text-xs leading-snug text-[#6b6c66]">
                      {charactersError ??
                        (isEn
                          ? "No character yet."
                          : "Aucun personnage pour le moment.")}
                    </p>
                    <div className="flex w-full gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 min-w-0 flex-1 gap-1 rounded-lg px-1.5 text-[11px] font-medium"
                        onClick={() => setCreateMode("simple")}
                      >
                        <ImagePlus size={12} />
                        {isEn ? "Import" : "Sans IA"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 min-w-0 flex-1 gap-1 rounded-lg px-1.5 text-[11px] font-medium"
                        onClick={() => setCreateMode("full")}
                      >
                        <Wand2 size={12} />
                        {isEn ? "With AI" : "Avec IA"}
                      </Button>
                    </div>
                    {charactersError ? (
                      <button
                        type="button"
                        onClick={reloadCharacters}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[#6b6c66] transition-colors hover:bg-[#1c1c19]/[0.05] hover:text-[#1c1c19] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b83e6]/40"
                      >
                        <RefreshCw size={11} />
                        {isEn ? "Retry" : "Réessayer"}
                      </button>
                    ) : null}
                  </div>
                )}
              </div>

              {!isSimpleVideo ? (
                <div
                  className={cn(
                    "flex min-h-0 min-w-0 shrink-0 flex-col gap-1.5 rounded-xl bg-[#f6f7f2] p-2 ring-1 ring-[#1c1c19]/[0.07] max-lg:flex-1 max-lg:basis-0",
                    mobileStepClass("cast"),
                  )}
                >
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
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-[#1c1c19]/[0.05] text-[#6b6c66]">
                        <Music size={13} />
                      </span>
                      <span className="truncate text-[11px] font-medium tracking-wide text-[#6b6c66] uppercase">
                        {t.seriesMusic}
                      </span>
                    </div>
                    <span className="shrink-0 text-[10px] text-[#6b6c66]">
                      {isEn ? "Optional" : "Optionnel"}
                    </span>
                  </div>
                  <div className="flex min-h-[58px] flex-1 items-stretch gap-1.5 max-lg:min-h-[120px]">
                    <button
                      type="button"
                      onClick={() => musicInputRef.current?.click()}
                      title={
                        isEn
                          ? "1 track · MP3, WAV, M4A, AAC, OGG · 15 MB · 10 min max"
                          : "1 musique · MP3, WAV, M4A, AAC, OGG · 15 Mo · 10 min max"
                      }
                      className={cn(
                        "flex min-w-0 flex-1 items-center gap-1.5 rounded-lg border bg-[#ffffff] px-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b83e6]/40",
                        musicFile
                          ? "border-solid border-[#1c1c19]/[0.10] hover:border-[#1c1c19]/25"
                          : "border-dashed border-[#1c1c19]/[0.16] hover:border-[#1c1c19]/35 hover:bg-[#1c1c19]/[0.03]",
                      )}
                    >
                      <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#1c1c19]/[0.05] text-[#6b6c66]">
                        <Music size={14} />
                      </span>
                      <span className="min-w-0 flex-1 py-1">
                        <span className="block truncate text-xs font-medium leading-4 text-[#1c1c19]">
                          {musicFile
                            ? musicFile.name
                            : isEn
                              ? "Add audio"
                              : "Ajouter une musique"}
                        </span>
                        <span className="block truncate text-[10px] leading-4 text-[#6b6c66]">
                          {musicFile
                            ? isEn
                              ? "Click to replace"
                              : "Cliquer pour remplacer"
                            : "MP3, WAV, M4A, OGG"}
                        </span>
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
                        className="grid w-9 shrink-0 place-items-center rounded-lg bg-[#1c1c19]/[0.05] text-[#55564f] transition-colors hover:bg-[#1c1c19]/10 hover:text-[#1c1c19]"
                      >
                        <X size={13} />
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
            {musicError ? (
              <p className="-mt-1 text-[11px] text-[#d3182a]">{musicError}</p>
            ) : null}

            <div className={cn("contents", !isSimpleVideo && "lg:grid lg:grid-cols-2 lg:items-end lg:gap-2")}>
            {/* 3. Video Model */}
            <div className={cn("min-w-0 shrink-0 space-y-1 max-lg:flex max-lg:min-h-0 max-lg:flex-1 max-lg:flex-col", mobileStepClass("video"))}>
              <Label htmlFor="video-model" className="text-xs font-medium uppercase tracking-wider text-[#6b6c66] max-lg:sr-only">
                {isEn ? "Video model" : "Modèle vidéo"}
              </Label>
              <div className="hidden max-lg:grid max-lg:h-full max-lg:min-h-0 max-lg:flex-1 max-lg:grid-cols-2 max-lg:grid-rows-5 max-lg:gap-1.5 max-lg:overflow-hidden">
                {MODELS.map((item, index) => {
                  const active = item.id === modelId;
                  const lastOdd = index === MODELS.length - 1 && MODELS.length % 2 === 1;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => selectModel(item.id)}
                      className={cn(
                        "zy-video-choice flex h-full min-h-0 flex-col items-start justify-center gap-1 overflow-hidden rounded-xl px-3 py-2 text-left ring-1 ring-inset transition-colors",
                        lastOdd && "col-span-2",
                        active
                          ? "bg-[#d1fe17] text-black ring-[#1c1c19]"
                          : "bg-[#f3f4ef] text-[#1c1c19] ring-[#1c1c19]/[0.08]",
                      )}
                    >
                      <span className="flex w-full min-w-0 items-center gap-1.5">
                        <PipelineModelMark model={item} className="size-7 shrink-0 rounded-md" />
                        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{item.name}</span>
                      </span>
                      <span className="flex w-full min-w-0 items-center justify-between gap-2">
                        <span
                          className={cn(
                            "truncate text-[11px]",
                            active ? "text-black/70 dark:text-white/70" : "text-[#6b6c66]",
                          )}
                        >
                          {videoResolutions(item.id).join(" · ")}
                        </span>
                        <IntelligenceMark value={item.quality} isEn={isEn} />
                      </span>
                    </button>
                  );
                })}
              </div>
              <Select value={modelId} onValueChange={(value) => selectModel(value as ModelId)}>
                <SelectTrigger
                  id="video-model"
                  aria-label={isEn ? "Video model" : "Modèle vidéo"}
                  className="h-9 w-full min-w-0 rounded-lg border-[#1c1c19]/[0.08] bg-[#f3f4ef] px-2 max-lg:hidden"
                >
                  <SelectValue>
                    <span className="flex min-w-0 flex-1 items-center justify-between gap-1.5">
                      <span className="flex min-w-0 flex-1 items-center gap-1.5">
                        <PipelineModelMark model={selectedModel} className="size-5 shrink-0 rounded-md" />
                        <span className="min-w-0 flex-1 truncate text-xs font-medium text-[#1c1c19]">
                          {selectedModel.name}
                        </span>
                        <IntelligenceMark value={selectedModel.quality} isEn={isEn} />
                      </span>
                    </span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  align="start"
                  collisionPadding={8}
                  className="w-[320px] max-w-[calc(100vw-24px)] border-[#1c1c19]/10 bg-[#f3f4ef]"
                >
                  <SelectGroup>
                    {MODELS.map((item) => (
                      <SelectItem key={item.id} value={item.id} className="py-2">
                        <span className="flex w-full items-center gap-2.5">
                          <PipelineModelMark model={item} className="size-6 shrink-0 rounded-md" />
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="flex items-center justify-between gap-2">
                              <span className="truncate text-sm text-[#1c1c19]">{item.name}</span>
                              <IntelligenceMark value={item.quality} isEn={isEn} showLevel />
                            </span>
                            <span className="line-clamp-1 text-[11px] text-[#6b6c66]">
                              {isEn ? item.hintEn : item.hintFr}
                            </span>
                          </span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            {!isSimpleVideo ? (
              <div className={cn("min-w-0 shrink-0 space-y-1 max-lg:flex max-lg:min-h-0 max-lg:flex-1 max-lg:flex-col", mobileStepClass("image"))}>
                <Label htmlFor="video-image-model" className="text-xs font-medium uppercase tracking-wider text-[#6b6c66] max-lg:sr-only">
                  {isEn ? "Image model" : "Modèle d’image"}
                </Label>
                <div className="hidden max-lg:grid max-lg:h-full max-lg:min-h-0 max-lg:flex-1 max-lg:grid-cols-2 max-lg:grid-rows-3 max-lg:gap-1.5 max-lg:overflow-hidden">
                  {PIPELINE_MODELS.image.map((item, index) => {
                    const active = item.id === imageModelId;
                    const lastOdd = index === PIPELINE_MODELS.image.length - 1 && PIPELINE_MODELS.image.length % 2 === 1;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setImageModelId(item.id)}
                        className={cn(
                          "zy-video-choice flex h-full min-h-0 flex-col items-start justify-center gap-1 overflow-hidden rounded-xl px-3 py-2 text-left ring-1 ring-inset transition-colors",
                          lastOdd && "col-span-2",
                          active
                            ? "bg-[#d1fe17] text-black ring-[#1c1c19]"
                            : "bg-[#f3f4ef] text-[#1c1c19] ring-[#1c1c19]/[0.08]",
                        )}
                      >
                        <span className="flex w-full min-w-0 items-center gap-1.5">
                          <PipelineModelMark model={item} className="size-7 shrink-0 rounded-md" />
                          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{item.name}</span>
                        </span>
                        <span className="flex w-full min-w-0 items-center justify-between gap-2">
                          <span
                            className={cn(
                              "line-clamp-1 min-w-0 text-[11px]",
                              active ? "text-black/70 dark:text-white/70" : "text-[#6b6c66]",
                            )}
                          >
                            {isEn ? item.hintEn : item.hintFr}
                          </span>
                          <IntelligenceMark value={item.quality} isEn={isEn} />
                        </span>
                      </button>
                    );
                  })}
                </div>
                <Select value={imageModelId} onValueChange={setImageModelId}>
                  <SelectTrigger
                    id="video-image-model"
                    aria-label={isEn ? "Image model" : "Modèle d’image"}
                    className="h-9 w-full min-w-0 rounded-lg border-[#1c1c19]/[0.08] bg-[#f3f4ef] px-2 max-lg:hidden"
                  >
                    <SelectValue>
                      <span className="flex min-w-0 flex-1 items-center justify-between gap-1.5">
                        <span className="flex min-w-0 flex-1 items-center gap-1.5">
                          <PipelineModelMark model={selectedImageModel} className="size-5 shrink-0 rounded-md" />
                          <span className="min-w-0 flex-1 truncate text-xs font-medium text-[#1c1c19]">
                            {selectedImageModel.name}
                          </span>
                          <IntelligenceMark value={selectedImageModel.quality} isEn={isEn} />
                        </span>
                      </span>
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    align="start"
                    collisionPadding={8}
                    className="w-[320px] max-w-[calc(100vw-24px)] border-[#1c1c19]/10 bg-[#f3f4ef]"
                  >
                    <SelectGroup>
                      {PIPELINE_MODELS.image.map((item) => (
                        <SelectItem key={item.id} value={item.id} className="py-2">
                          <span className="flex w-full items-center gap-2.5">
                            <PipelineModelMark model={item} className="size-6 shrink-0 rounded-md" />
                            <span className="flex min-w-0 flex-1 flex-col">
                              <span className="flex items-center justify-between gap-2">
                                <span className="truncate text-sm text-[#1c1c19]">{item.name}</span>
                                <IntelligenceMark value={item.quality} isEn={isEn} showLevel />
                              </span>
                              <span className="line-clamp-1 text-[11px] text-[#6b6c66]">
                                {isEn ? item.hintEn : item.hintFr}
                              </span>
                            </span>
                          </span>
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            </div>

            {/* 4. Format / Duration / Quality segmented controls */}
            <div className={cn("shrink-0 space-y-1 max-lg:flex max-lg:min-h-0 max-lg:flex-1 max-lg:flex-col max-lg:gap-2 max-lg:space-y-0 max-lg:overflow-hidden", currentMobileStep === "format" ? "" : "max-lg:hidden")}>
              <div className="space-y-1 max-lg:flex max-lg:min-h-0 max-lg:flex-[3] max-lg:flex-col">
                <Label className="text-[11px] font-medium uppercase tracking-wider text-[#6b6c66] lg:text-xs">
                  {t.aspectRatio}
                </Label>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#f3f4ef] p-0.5 ring-1 ring-[#1c1c19]/[0.07] max-lg:min-h-0 max-lg:flex-1 max-lg:gap-1.5 max-lg:bg-transparent max-lg:p-0 max-lg:ring-0">
                  {ASPECTS.map((value) => {
                    const active = aspect === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setAspect(value)}
                        className={cn(
                          "zy-video-choice flex h-7 items-center justify-center gap-1.5 rounded-lg text-xs font-medium hf-motion max-lg:h-full max-lg:min-h-0 max-lg:rounded-xl max-lg:text-base",
                          active
                            ? "bg-[#d1fe17] text-black shadow-sm"
                            : "text-[#55564f] hover:bg-[#1c1c19]/[0.05] hover:text-[#1c1c19] max-lg:bg-[#f3f4ef] max-lg:ring-1 max-lg:ring-[#1c1c19]/[0.08]",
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
                <Label className="text-[11px] font-medium uppercase tracking-wider text-[#6b6c66] lg:text-xs">
                  {t.duration}
                </Label>
                <div className="grid grid-cols-5 gap-1 rounded-xl bg-[#f3f4ef] p-0.5 ring-1 ring-[#1c1c19]/[0.07] max-lg:min-h-0 max-lg:flex-1 max-lg:gap-1.5 max-lg:bg-transparent max-lg:p-0 max-lg:ring-0">
                  {DURATIONS.map((value) => {
                    const active = duration === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setDuration(value)}
                        className={cn(
                          "zy-video-choice h-7 rounded-lg text-xs font-medium tabular-nums hf-motion max-lg:h-full max-lg:min-h-0 max-lg:rounded-xl max-lg:text-sm",
                          active
                            ? "bg-[#d1fe17] text-black"
                            : "text-[#55564f] hover:bg-[#1c1c19]/[0.05] hover:text-[#1c1c19] max-lg:bg-[#f3f4ef] max-lg:ring-1 max-lg:ring-[#1c1c19]/[0.08]",
                        )}
                      >
                        {value}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1 max-lg:flex max-lg:min-h-0 max-lg:flex-[3] max-lg:flex-col">
                <Label className="text-[11px] font-medium uppercase tracking-wider text-[#6b6c66] lg:text-xs">
                  {t.quality}
                </Label>
                <div
                  className={cn(
                    "grid gap-1 rounded-xl bg-[#f3f4ef] p-0.5 ring-1 ring-[#1c1c19]/[0.07] max-lg:min-h-0 max-lg:flex-1 max-lg:gap-1.5 max-lg:bg-transparent max-lg:p-0 max-lg:ring-0",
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
                        aria-pressed={active}
                        onClick={() => setQuality(value)}
                        className={cn(
                          "zy-video-choice h-7 rounded-lg text-xs font-medium tabular-nums hf-motion max-lg:h-full max-lg:min-h-0 max-lg:rounded-xl max-lg:text-base",
                          active
                            ? "bg-[#d1fe17] text-black"
                            : "text-[#55564f] hover:bg-[#1c1c19]/[0.05] hover:text-[#1c1c19] max-lg:bg-[#f3f4ef] max-lg:ring-1 max-lg:ring-[#1c1c19]/[0.08]",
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
              <Label htmlFor="video-theme" className="text-xs font-medium uppercase tracking-wider text-[#6b6c66] max-lg:sr-only">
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
                  className="h-9 w-full rounded-lg border-[#1c1c19]/[0.08] bg-[#f3f4ef] max-lg:hidden"
                >
                  <SelectValue>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="relative size-6 shrink-0 overflow-hidden rounded-md ring-1 ring-[#1c1c19]/10">
                        <Image
                          src={THEME_IMAGES[activeTheme.id]}
                          alt=""
                          fill
                          quality={75}
                          sizes="48px"
                          className="object-cover"
                        />
                      </span>
                      <span className="truncate text-sm font-medium text-[#1c1c19]">
                        {activeTheme.name}
                      </span>
                    </span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  align="start"
                  className="max-h-64 w-[var(--radix-select-trigger-width)] border-[#1c1c19]/10 bg-[#f3f4ef]"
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
              <div className="rounded-xl bg-[#f6f7f2] p-3 ring-1 ring-[#1c1c19]/[0.07]">
                <p className="text-[11px] uppercase tracking-wider text-[#6b6c66]">{t.prompt}</p>
                <p className="mt-1 text-sm leading-relaxed text-[#1c1c19]">{prompt.trim()}</p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-[#3f403b]">
                <div className="rounded-lg bg-[#f6f7f2] px-3 py-2 ring-1 ring-[#1c1c19]/[0.07]">{selectedModel.name}</div>
                <div className="rounded-lg bg-[#f6f7f2] px-3 py-2 ring-1 ring-[#1c1c19]/[0.07]">{aspect} · {duration} · {quality}</div>
                {selectedCharacters.length > 0 ? (
                  <div className="col-span-2 rounded-lg bg-[#f6f7f2] px-3 py-2 ring-1 ring-[#1c1c19]/[0.07]">
                    {selectedCharacters.map((char) => char.name).join(", ")}
                  </div>
                ) : null}
                {!isSimpleVideo ? (
                  <div className="col-span-2 rounded-lg bg-[#f6f7f2] px-3 py-2 ring-1 ring-[#1c1c19]/[0.07]">
                    {activeTheme.name} · {selectedImageModel.name} · {musicFile?.name ?? (isEn ? "No music file" : "Sans fichier musique")}
                  </div>
                ) : null}
                {isSimpleVideo && photoFile ? (
                  <div className="col-span-2 rounded-lg bg-[#f6f7f2] px-3 py-2 ring-1 ring-[#1c1c19]/[0.07]">{photoFile.name}</div>
                ) : null}
              </div>
            </div>
          </div>

          {/* Pinned generate CTA footer */}
          <div className="shrink-0 border-t border-[#1c1c19]/[0.06] bg-[#ffffff]/95 px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:px-4">
            <Button
              variant="brand"
              className="hidden h-10 w-full rounded-lg text-sm font-semibold lg:inline-flex"
              disabled={!canGenerate}
              onClick={generate}
            >
              <Sparkles size={15} />
              {t.generate}
              <span className="ml-auto font-mono text-xs font-medium opacity-80">{PROJECT_RESERVATION_CREDITS} cr</span>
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
                  <span className="ml-auto font-mono text-xs font-medium opacity-80">{PROJECT_RESERVATION_CREDITS} cr</span>
                </Button>
              )}
            </div>
            <p className="mt-1 text-center text-[10px] leading-4 text-[#6b6c66]">
              {isEn
                ? `Starting a project reserves ${PROJECT_RESERVATION_CREDITS} credits, regardless of model or duration.`
                : `Le lancement réserve ${PROJECT_RESERVATION_CREDITS} crédits, quel que soit le modèle ou la durée.`}
            </p>
          </div>
        </aside>
      </div>

      {/* Character Picker Modal */}
      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="flex max-h-[calc(100vh-1.5rem)] flex-col gap-0 overflow-hidden border-[#1c1c19]/10 bg-[#f6f7f2] p-0 text-[#1c1c19] supports-[height:100dvh]:max-h-[calc(100dvh-1.5rem)] sm:max-w-xl">
          <DialogHeader className="shrink-0 border-b border-[#1c1c19]/[0.08] px-4 py-3.5 text-left sm:px-5">
            <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Users size={17} className="text-[#6b6c66]" />
              {isEn ? "Select characters" : "Choisir vos personnages"}
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm">
              {isEn
                ? "Pick a character or create a new one for this video."
                : "Sélectionnez un personnage ou ajoutez-en un nouveau pour cette vidéo."}
            </DialogDescription>
          </DialogHeader>

          <div className="shrink-0 border-b border-[#1c1c19]/[0.06] px-3 py-2 sm:px-4">
            <div className="relative">
              <Search
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6b6c66]"
              />
              <Input
                value={pickerSearch}
                onChange={(event) => setPickerSearch(event.target.value)}
                placeholder={isEn ? "Search your cast..." : "Rechercher un personnage..."}
                className="h-9 rounded-xl border-[#1c1c19]/[0.08] bg-[#ffffff] pl-9 text-[16px] focus-visible:border-[#0b83e6] focus-visible:ring-1 focus-visible:ring-[#0b83e6]/35 sm:text-sm"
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
                        "group relative aspect-[3/4] overflow-hidden rounded-xl bg-[#101114] text-left hf-motion",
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
                <Users size={24} className="text-[#6b6c66]" />
                <p className="mt-2 text-sm text-[#6b6c66]">
                  {isEn ? "No matching character." : "Aucun personnage trouvé."}
                </p>
              </div>
            )}
          </div>

          <DialogFooter className="m-0 flex-col gap-2 rounded-b-xl border-t border-[#1c1c19]/[0.08] bg-[#f6f7f2] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:px-5">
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
                className="h-9 flex-1 gap-1.5 rounded-xl border-[#1c1c19]/15 text-xs text-[#1c1c19] sm:flex-initial"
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
