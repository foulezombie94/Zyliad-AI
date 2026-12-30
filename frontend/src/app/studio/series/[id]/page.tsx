"use client";

import Image from "next/image";
import Link from "next/link";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Check,
  Clapperboard,
  Film,
  Image as ImageIcon,
  ImagePlus,
  LayoutGrid,
  Loader2,
  Lock,
  Palette,
  Plus,
  Settings,
  Sparkles,
  Users,
  Wand2,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { workspaceProjectHref } from "@/components/workspace/workspaceNav";
import { CharacterCreateDialog, type CharacterDraft } from "@/components/CharacterCreateDialog";
import { CharacterPortrait } from "@/components/CharacterPortrait";
import { PipelineModelMark } from "@/components/PipelineModelMark";
import {
  SeriesRenderSettings,
  type SeriesRenderSelection,
} from "@/components/SeriesRenderSettings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { DEFAULT_PIPELINE, pipelineModel } from "@/lib/pipeline-models";
import { THEME_IMAGES, themeById, type ThemeId } from "@/lib/themes";
import type { Character, Episode, EpisodeIdea, EpisodeScene, Generation, SeriesDetail } from "@/lib/types";
import { cn } from "@/lib/utils";

type SeriesFormat = "vertical" | "horizontal" | "square";

export default function SeriesWorkspacePage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-[#6b6c66]">...</div>}>
      <SeriesWorkspace />
    </Suspense>
  );
}

function SeriesWorkspace() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { locale, t } = useLanguage();
  const [detail, setDetail] = useState<SeriesDetail | null>(null);
  const [tab, setTab] = useState("overview");
  const [library, setLibrary] = useState<Character[]>([]);
  const [castOpen, setCastOpen] = useState(false);
  const [castMode, setCastMode] = useState<"full" | "simple">("full");
  const [episodeTitle, setEpisodeTitle] = useState("");
  const [episodePrompt, setEpisodePrompt] = useState("");
  const [ideas, setIdeas] = useState<EpisodeIdea[]>([]);
  const [activeEpisode, setActiveEpisode] = useState<Episode | null>(null);
  const [scenes, setScenes] = useState<EpisodeScene[]>([]);
  const [memory, setMemory] = useState("");
  const [format, setFormat] = useState<SeriesFormat>("vertical");
  const [render, setRender] = useState<SeriesRenderSelection>({
    image_model: DEFAULT_PIPELINE.image,
    video_model: DEFAULT_PIPELINE.video,
    subtitles: true,
    music: true,
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [savingMemory, setSavingMemory] = useState(false);
  const [memorySaved, setMemorySaved] = useState(false);

  async function refresh() {
    const next = await api<SeriesDetail>(`/v1/series/${params.id}`);
    setDetail((current) => {
      if (!current) {
        setRender({
          image_model: next.image_model || DEFAULT_PIPELINE.image,
          video_model: next.video_model || DEFAULT_PIPELINE.video,
          subtitles: next.subtitles ?? true,
          music: next.music ?? true,
        });
        setFormat((next.format as SeriesFormat) || "vertical");
      }
      return next;
    });
    setMemory(next.memory.summary);
    if (!activeEpisode && next.episodes[0]) {
      await openEpisode(next.episodes[0].id);
    }
  }

  async function openEpisode(episodeId: string) {
    const payload = await api<Episode & { scenes: EpisodeScene[] }>(
      `/v1/series/${params.id}/episodes/${episodeId}`,
    );
    setActiveEpisode(payload);
    setScenes(payload.scenes ?? []);
    setEpisodeTitle(payload.title);
    setEpisodePrompt(payload.prompt);
  }

  useEffect(() => {
    refresh().catch((err: Error) => setError(err.message));
    api<Character[]>("/v1/characters")
      .then(setLibrary)
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  async function addCharacter(draft: CharacterDraft) {
    await api(`/v1/series/${params.id}/characters`, {
      method: "POST",
      body: JSON.stringify(draft),
    });
    await refresh();
    const items = await api<Character[]>("/v1/characters");
    setLibrary(items);
  }

  async function attachExisting(characterId: string) {
    await api(`/v1/series/${params.id}/characters`, {
      method: "POST",
      body: JSON.stringify({ character_id: characterId }),
    });
    await refresh();
  }

  async function detachCharacter(characterId: string) {
    await api(`/v1/series/${params.id}/characters/${characterId}`, { method: "DELETE" });
    await refresh();
  }

  async function createEpisode(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const created = await api<Episode>(`/v1/series/${params.id}/episodes`, {
        method: "POST",
        body: JSON.stringify({ title: episodeTitle, prompt: episodePrompt }),
      });
      await refresh();
      await openEpisode(created.id);
      setTab("episodes");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function loadIdeas() {
    const result = await api<{ ideas: EpisodeIdea[] }>(`/v1/series/${params.id}/ideas`, {
      method: "POST",
    });
    setIdeas(result.ideas ?? []);
  }

  async function writeEpisode() {
    if (!activeEpisode) return;
    setLoading(true);
    setError(null);
    try {
      await api(`/v1/series/${params.id}/episodes/${activeEpisode.id}`, {
        method: "PATCH",
        body: JSON.stringify({ title: episodeTitle, prompt: episodePrompt }),
      });
      const payload = await api<Episode & { scenes: EpisodeScene[] }>(
        `/v1/series/${params.id}/episodes/${activeEpisode.id}/preview`,
        { method: "POST" },
      );
      setActiveEpisode(payload);
      setScenes(payload.scenes ?? []);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function saveRenderSettings(next = render, nextFormat = format) {
    setSavingSettings(true);
    setSettingsSaved(false);
    setError(null);
    try {
      await api(`/v1/series/${params.id}`, {
        method: "PATCH",
        body: JSON.stringify({ ...next, format: nextFormat }),
      });
      await refresh();
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 2200);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setSavingSettings(false);
    }
  }

  async function generateEpisode() {
    if (!activeEpisode) return;
    setLoading(true);
    setError(null);
    try {
      await saveRenderSettings();
      const generation = await api<Generation>(
        `/v1/series/${params.id}/episodes/${activeEpisode.id}/generate`,
        { method: "POST", body: JSON.stringify(render) },
      );
      router.push(workspaceProjectHref(generation.project_id, generation.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function saveMemory() {
    setSavingMemory(true);
    setMemorySaved(false);
    setError(null);
    try {
      await api(`/v1/series/${params.id}/memory`, {
        method: "PATCH",
        body: JSON.stringify({ summary: memory }),
      });
      await refresh();
      setMemorySaved(true);
      setTimeout(() => setMemorySaved(false), 2200);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setSavingMemory(false);
    }
  }

  if (!detail) {
    return (
      <div className="grid gap-4 p-4 md:p-6">
        <Skeleton className="h-48 rounded-2xl bg-[#1c1c19]/[0.06]" />
        <Skeleton className="h-10 w-96 rounded-xl bg-[#1c1c19]/[0.06]" />
        <p className="text-sm text-[#6b6c66]">{error}</p>
      </div>
    );
  }

  const theme = themeById(detail.theme === "custom" ? "realistic" : detail.theme);
  const selectedImage = pipelineModel("image", render.image_model);
  const selectedVideo = pipelineModel("video", render.video_model);
  const availableLibrary = library.filter(
    (character) => !detail.characters.some((item) => item.id === character.id),
  );

  const statusLabel =
    detail.status === "in_progress"
      ? t.seriesInProgress
      : detail.status === "completed"
        ? t.seriesCompleted
        : t.seriesDraft;

  const formats: Array<{
    id: SeriesFormat;
    label: string;
    hint: string;
    boxClass: string;
  }> = [
    {
      id: "vertical",
      label: t.seriesFormatVertical,
      hint: t.seriesFormatVerticalHint,
      boxClass: "h-6 w-3.5",
    },
    {
      id: "horizontal",
      label: t.seriesFormatHorizontal,
      hint: t.seriesFormatHorizontalHint,
      boxClass: "h-3.5 w-6",
    },
    {
      id: "square",
      label: t.seriesFormatSquare,
      hint: t.seriesFormatSquareHint,
      boxClass: "h-5 w-5",
    },
  ];
  const activeFormat = formats.find((item) => item.id === format) ?? formats[0];

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-5 md:px-6 md:py-6">
      {/* Hero Banner */}
      <Card className="relative overflow-hidden rounded-2xl border-0 bg-[#141618] py-0 ring-1 ring-white/[0.07]">
        <div className="relative h-48 sm:h-52 [@media(max-height:460px)]:h-36">
          <Image
            src={THEME_IMAGES[(detail.theme as ThemeId) || "realistic"] ?? "/themes/realistic.jpg"}
            alt=""
            fill
            priority
            quality={85}
            className="object-cover"
            sizes="(max-width: 768px) 100vw, 1400px"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#141618] via-[#141618]/60 to-black/25" />

          {/* Top overlay bar */}
          <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-2 p-4">
            <Link
              href="/studio/series"
              className="inline-flex items-center gap-1.5 rounded-full bg-black/50 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-md ring-1 ring-white/15 transition-colors hover:bg-black/70"
            >
              <ArrowLeft size={13} />
              {t.seriesBackToList}
            </Link>
            <Badge
              variant="outline"
              className="border-white/15 bg-black/50 text-[11px] text-white backdrop-blur-md"
            >
              {statusLabel}
            </Badge>
          </div>

          {/* Bottom hero info */}
          <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-4 p-5">
            <div className="min-w-0 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  {detail.title}
                </h1>
                <Badge
                  variant="outline"
                  className="border-[#d1fe17]/40 bg-[#d1fe17]/10 text-[11px] font-medium text-[#d1fe17]"
                >
                  {detail.theme === "custom" ? t.seriesCustom : theme.name}
                </Badge>
                <Badge
                  variant="outline"
                  className="border-white/15 bg-white/[0.06] text-[11px] text-[#d4d4d4]"
                >
                  {activeFormat.label}
                </Badge>
              </div>
              <p className="mt-1.5 line-clamp-2 text-sm text-[#c4c4c4]">
                {detail.logline || t.seriesLockedTheme}
              </p>
            </div>

            <div className="hidden items-center gap-2 lg:flex">
              <span className="inline-flex items-center gap-2 rounded-xl bg-black/50 px-2.5 py-1.5 text-xs text-white backdrop-blur-md ring-1 ring-white/10">
                <PipelineModelMark model={selectedImage} className="size-5 rounded-md" />
                {selectedImage.name}
              </span>
              <span className="inline-flex items-center gap-2 rounded-xl bg-black/50 px-2.5 py-1.5 text-xs text-white backdrop-blur-md ring-1 ring-white/10">
                <PipelineModelMark model={selectedVideo} className="size-5 rounded-md" />
                {selectedVideo.name}
              </span>
            </div>
          </div>
        </div>
      </Card>

      {/* Compact Segmented Tabs (5-column stacked grid on mobile, inline pill bar on PC) */}
      <Tabs value={tab} onValueChange={setTab} className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList className="grid w-full grid-cols-5 gap-1 rounded-xl bg-[#f8f9f4] p-1 ring-1 ring-[#1c1c19]/[0.07] group-data-horizontal/tabs:h-auto sm:inline-flex sm:w-auto sm:max-w-full sm:justify-start sm:overflow-x-auto sm:group-data-horizontal/tabs:h-10">
            <TabsTrigger
              value="overview"
              className="h-auto min-w-0 flex-col gap-1 overflow-hidden rounded-lg px-0.5 py-2 text-[9px] leading-none data-active:bg-[#1c1c19]/[0.08] data-active:text-[#1c1c19] min-[375px]:px-1 min-[375px]:text-[10px] sm:h-8 sm:flex-none sm:flex-row sm:gap-1.5 sm:overflow-visible sm:px-3 sm:py-0 sm:text-xs"
            >
              <LayoutGrid size={14} className="sm:size-[13px]" />
              <span className="w-full truncate text-center sm:w-auto sm:overflow-visible">{t.seriesOverview}</span>
            </TabsTrigger>
            <TabsTrigger
              value="characters"
              className="relative h-auto min-w-0 flex-col gap-1 overflow-hidden rounded-lg px-0.5 py-2 text-[9px] leading-none data-active:bg-[#1c1c19]/[0.08] data-active:text-[#1c1c19] min-[375px]:px-1 min-[375px]:text-[10px] sm:h-8 sm:flex-none sm:flex-row sm:gap-1.5 sm:overflow-visible sm:px-3 sm:py-0 sm:text-xs"
            >
              <Users size={14} className="sm:size-[13px]" />
              <span className="w-full truncate text-center sm:hidden">{locale === "en" ? "Cast" : "Perso."}</span>
              <span className="hidden sm:inline">{t.seriesCast}</span>
              <span className="absolute top-1 right-0.5 rounded bg-[#1c1c19]/[0.08] px-1 py-0 text-[8px] leading-tight text-[#55564f] min-[375px]:right-1 min-[375px]:text-[9px] sm:static sm:rounded-md sm:bg-[#1c1c19]/[0.06] sm:px-1.5 sm:py-0.5 sm:text-[10px] sm:text-[#6b6c66]">
                {detail.characters.length}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="episodes"
              className="relative h-auto min-w-0 flex-col gap-1 overflow-hidden rounded-lg px-0.5 py-2 text-[9px] leading-none data-active:bg-[#1c1c19]/[0.08] data-active:text-[#1c1c19] min-[375px]:px-1 min-[375px]:text-[10px] sm:h-8 sm:flex-none sm:flex-row sm:gap-1.5 sm:overflow-visible sm:px-3 sm:py-0 sm:text-xs"
            >
              <Clapperboard size={14} className="sm:size-[13px]" />
              <span className="w-full truncate text-center sm:hidden">{locale === "en" ? "Ep." : "Ép."}</span>
              <span className="hidden sm:inline">{t.seriesEpisodeList}</span>
              <span className="absolute top-1 right-0.5 rounded bg-[#1c1c19]/[0.08] px-1 py-0 text-[8px] leading-tight text-[#55564f] min-[375px]:right-1 min-[375px]:text-[9px] sm:static sm:rounded-md sm:bg-[#1c1c19]/[0.06] sm:px-1.5 sm:py-0.5 sm:text-[10px] sm:text-[#6b6c66]">
                {detail.episodes.length}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="continuity"
              className="h-auto min-w-0 flex-col gap-1 overflow-hidden rounded-lg px-0.5 py-2 text-[9px] leading-none data-active:bg-[#1c1c19]/[0.08] data-active:text-[#1c1c19] min-[375px]:px-1 min-[375px]:text-[10px] sm:h-8 sm:flex-none sm:flex-row sm:gap-1.5 sm:overflow-visible sm:px-3 sm:py-0 sm:text-xs"
            >
              <BookOpen size={14} className="sm:size-[13px]" />
              <span className="w-full truncate text-center sm:hidden">{locale === "en" ? "Story" : "Suite"}</span>
              <span className="hidden sm:inline">{t.seriesContinuity}</span>
            </TabsTrigger>
            <TabsTrigger
              value="settings"
              className="h-auto min-w-0 flex-col gap-1 overflow-hidden rounded-lg px-0.5 py-2 text-[9px] leading-none data-active:bg-[#1c1c19]/[0.08] data-active:text-[#1c1c19] min-[375px]:px-1 min-[375px]:text-[10px] sm:h-8 sm:flex-none sm:flex-row sm:gap-1.5 sm:overflow-visible sm:px-3 sm:py-0 sm:text-xs"
            >
              <Settings size={14} className="sm:size-[13px]" />
              <span className="w-full truncate text-center sm:hidden">{locale === "en" ? "Set." : "Régl."}</span>
              <span className="hidden sm:inline">{t.seriesSettings}</span>
            </TabsTrigger>
          </TabsList>

          {tab === "overview" || tab === "episodes" ? (
            <Button
              variant="brand"
              className="h-9 w-full rounded-xl px-4 text-xs sm:w-auto"
              onClick={() => setTab("episodes")}
            >
              <Plus size={14} />
              {t.seriesNewEpisode}
            </Button>
          ) : null}
        </div>

        {error ? (
          <div className="mt-3 rounded-xl bg-[#fdecee] px-3.5 py-2.5 text-sm text-[#b5104a] ring-1 ring-[#d3182a]/25">
            {error}
          </div>
        ) : null}

        {/* OVERVIEW */}
        <TabsContent value="overview" className="mt-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="rounded-2xl border-0 bg-[#f8f9f4] ring-1 ring-[#1c1c19]/[0.06]">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardDescription className="text-xs">{t.seriesCast}</CardDescription>
                <span className="grid size-8 place-items-center rounded-lg bg-[#1c1c19]/[0.05] text-[#55750a]">
                  <Users size={15} />
                </span>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-semibold text-[#1c1c19]">{detail.characters.length}</p>
              </CardContent>
            </Card>
            <Card className="rounded-2xl border-0 bg-[#f8f9f4] ring-1 ring-[#1c1c19]/[0.06]">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardDescription className="text-xs">{t.seriesEpisodeList}</CardDescription>
                <span className="grid size-8 place-items-center rounded-lg bg-[#1c1c19]/[0.05] text-[#55750a]">
                  <Clapperboard size={15} />
                </span>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-semibold text-[#1c1c19]">{detail.episodes.length}</p>
              </CardContent>
            </Card>
            <Card className="rounded-2xl border-0 bg-[#f8f9f4] ring-1 ring-[#1c1c19]/[0.06]">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardDescription className="text-xs">{t.seriesImageModel}</CardDescription>
                <ImageIcon size={15} className="text-[#6b6c66]" />
              </CardHeader>
              <CardContent className="flex items-center gap-2.5">
                <PipelineModelMark model={selectedImage} className="size-8 rounded-lg ring-1 ring-[#1c1c19]/[0.08]" />
                <p className="truncate text-sm font-medium text-[#1c1c19]">{selectedImage.name}</p>
              </CardContent>
            </Card>
            <Card className="rounded-2xl border-0 bg-[#f8f9f4] ring-1 ring-[#1c1c19]/[0.06]">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardDescription className="text-xs">{t.seriesVideoModel}</CardDescription>
                <Film size={15} className="text-[#6b6c66]" />
              </CardHeader>
              <CardContent className="flex items-center gap-2.5">
                <PipelineModelMark model={selectedVideo} className="size-8 rounded-lg ring-1 ring-[#1c1c19]/[0.08]" />
                <p className="truncate text-sm font-medium text-[#1c1c19]">{selectedVideo.name}</p>
              </CardContent>
            </Card>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <Card className="rounded-2xl border-0 bg-[#f8f9f4] ring-1 ring-[#1c1c19]/[0.06]">
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base text-[#1c1c19]">{t.seriesMemory}</CardTitle>
                  <CardDescription>{t.seriesContinuity}</CardDescription>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  className="rounded-lg"
                  onClick={() => setTab("continuity")}
                >
                  {t.seriesContinuity}
                </Button>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm leading-6 text-[#3f403b]">
                  {detail.memory.summary || detail.logline || "—"}
                </p>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-0 bg-[#f8f9f4] ring-1 ring-[#1c1c19]/[0.06]">
              <CardHeader>
                <CardTitle className="text-base text-[#1c1c19]">{t.seriesQuickActions}</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2">
                <Button
                  variant="secondary"
                  className="h-10 justify-start gap-2.5 rounded-xl bg-[#ffffff] text-[#1c1c19] ring-1 ring-[#1c1c19]/[0.07] hover:bg-[#1c1c19]/[0.07]"
                  onClick={() => setTab("episodes")}
                >
                  <Clapperboard size={15} className="text-[#55750a]" />
                  {t.seriesCreateEpisode}
                </Button>
                <Button
                  variant="secondary"
                  className="h-10 justify-start gap-2.5 rounded-xl bg-[#ffffff] text-[#1c1c19] ring-1 ring-[#1c1c19]/[0.07] hover:bg-[#1c1c19]/[0.07]"
                  onClick={() => {
                    setTab("characters");
                    setCastOpen(true);
                  }}
                >
                  <Users size={15} className="text-[#55750a]" />
                  {t.seriesAddCharacter}
                </Button>
                <Button
                  variant="secondary"
                  className="h-10 justify-start gap-2.5 rounded-xl bg-[#ffffff] text-[#1c1c19] ring-1 ring-[#1c1c19]/[0.07] hover:bg-[#1c1c19]/[0.07]"
                  onClick={() => setTab("settings")}
                >
                  <Settings size={15} className="text-[#55750a]" />
                  {t.seriesSettings}
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* CHARACTERS */}
        <TabsContent value="characters" className="mt-4">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#6b6c66]">{t.charactersLockedSheet}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                className="rounded-xl"
                onClick={() => {
                  setCastMode("simple");
                  setCastOpen(true);
                }}
              >
                <ImagePlus size={14} />
                {locale === "en" ? "Add without AI" : "Ajouter sans IA"}
              </Button>
              <Button
                variant="brand"
                className="rounded-xl"
                onClick={() => {
                  setCastMode("full");
                  setCastOpen(true);
                }}
              >
                <Plus size={14} />
                {t.charactersCreate}
              </Button>
            </div>
          </div>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            {detail.characters.length === 0 ? (
              <Card className="flex flex-col items-center justify-center rounded-2xl border-0 bg-[#f8f9f4] py-12 text-center ring-1 ring-[#1c1c19]/[0.06]">
                <span className="grid size-11 place-items-center rounded-xl bg-[#1c1c19]/[0.05] text-[#55750a]">
                  <Users size={20} />
                </span>
                <p className="mt-3 text-sm font-medium text-[#1c1c19]">{t.seriesNoCharacters}</p>
                <p className="mt-1 max-w-sm text-xs text-[#6b6c66]">{t.seriesNoCharactersHint}</p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <Button
                    variant="secondary"
                    className="rounded-xl"
                    onClick={() => {
                      setCastMode("simple");
                      setCastOpen(true);
                    }}
                  >
                    <ImagePlus size={14} />
                    {locale === "en" ? "Add without AI" : "Ajouter sans IA"}
                  </Button>
                  <Button
                    variant="brand"
                    className="rounded-xl"
                    onClick={() => {
                      setCastMode("full");
                      setCastOpen(true);
                    }}
                  >
                    <Plus size={14} />
                    {t.charactersCreate}
                  </Button>
                </div>
              </Card>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {detail.characters.map((character) => (
                  <Card
                    key={character.id}
                    className="overflow-hidden rounded-2xl border-0 bg-[#f8f9f4] py-0 ring-1 ring-[#1c1c19]/[0.06] transition-colors hover:ring-[#1c1c19]/20"
                  >
                    <div className="aspect-[3/4]">
                      <CharacterPortrait assetId={character.reference_asset_id} name={character.name} />
                    </div>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base text-[#1c1c19]">{character.name}</CardTitle>
                      <CardDescription className="line-clamp-2">
                        {character.appearance.description || character.identity.personality}
                      </CardDescription>
                    </CardHeader>
                    <CardFooter className="border-t border-[#1c1c19]/[0.06] bg-transparent py-3">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="rounded-lg"
                        onClick={() => void detachCharacter(character.id)}
                      >
                        {t.charactersDetach}
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}

            <Card className="h-fit rounded-2xl border-0 bg-[#f8f9f4] ring-1 ring-[#1c1c19]/[0.06]">
              <CardHeader>
                <CardTitle className="text-base text-[#1c1c19]">{t.charactersUseLibrary}</CardTitle>
                <CardDescription>{t.charactersLibrary}</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2">
                {availableLibrary.length === 0 ? (
                  <p className="rounded-xl bg-[#ffffff] p-3 text-xs text-[#6b6c66]">
                    {t.seriesEmptyLibrary}
                  </p>
                ) : (
                  availableLibrary.map((character) => (
                    <button
                      key={character.id}
                      type="button"
                      onClick={() => void attachExisting(character.id)}
                      className="flex items-center gap-3 rounded-xl bg-[#ffffff] p-2 text-left ring-1 ring-[#1c1c19]/[0.06] transition-colors hover:bg-[#f0f1ec] hover:ring-[#1c1c19]/20"
                    >
                      <div className="size-11 shrink-0 overflow-hidden rounded-lg">
                        <CharacterPortrait assetId={character.reference_asset_id} name={character.name} />
                      </div>
                      <span className="truncate text-sm font-medium text-[#1c1c19]">{character.name}</span>
                      <Plus size={14} className="ml-auto shrink-0 text-[#55750a]" />
                    </button>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
          <CharacterCreateDialog
            open={castOpen}
            onOpenChange={setCastOpen}
            mode={castMode}
            lockedTheme={detail.theme === "custom" ? "realistic" : (detail.theme as ThemeId)}
            onCreate={addCharacter}
          />
        </TabsContent>

        {/* EPISODES */}
        <TabsContent value="episodes" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
            <Card className="h-fit rounded-2xl border-0 bg-[#f8f9f4] ring-1 ring-[#1c1c19]/[0.06]">
              <CardHeader className="pb-3">
                <CardTitle className="text-base text-[#1c1c19]">{t.seriesEpisodeList}</CardTitle>
              </CardHeader>
              <CardContent>
                {detail.episodes.length === 0 ? (
                  <div className="rounded-xl bg-[#ffffff] p-4 text-center ring-1 ring-[#1c1c19]/[0.06]">
                    <p className="text-xs font-medium text-[#1c1c19]">{t.seriesNoEpisodes}</p>
                    <p className="mt-1 text-[11px] text-[#6b6c66]">{t.seriesNoEpisodesHint}</p>
                  </div>
                ) : (
                  <ScrollArea className="max-h-[460px] pr-2">
                    <div className="grid gap-2">
                      {detail.episodes.map((episode) => (
                        <button
                          key={episode.id}
                          type="button"
                          onClick={() => void openEpisode(episode.id)}
                          className={cn(
                            "rounded-xl px-3 py-3 text-left ring-1 hf-motion",
                            activeEpisode?.id === episode.id
                              ? "bg-[#ebece7] ring-[#1c1c19]"
                              : "bg-[#ffffff] ring-[#1c1c19]/[0.06] hover:ring-[#1c1c19]/20",
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-sm font-medium text-[#1c1c19]">
                              {episode.number}. {episode.title}
                            </p>
                          </div>
                          <p className="mt-1 line-clamp-2 text-xs text-[#6b6c66]">
                            {episode.summary || episode.prompt}
                          </p>
                        </button>
                      ))}
                    </div>
                  </ScrollArea>
                )}
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-0 bg-[#f8f9f4] ring-1 ring-[#1c1c19]/[0.06]">
              <CardHeader>
                <CardTitle className="text-base text-[#1c1c19]">{t.seriesNewEpisode}</CardTitle>
                <CardDescription>{t.seriesLockedTheme}</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={createEpisode} className="grid gap-3.5">
                  <Input
                    className="rounded-xl bg-[#ffffff]"
                    placeholder={t.seriesCreateEpisode}
                    value={episodeTitle}
                    onChange={(event) => setEpisodeTitle(event.target.value)}
                  />
                  <Textarea
                    className="min-h-28 rounded-xl bg-[#ffffff]"
                    placeholder={t.promptPlaceholder}
                    value={episodePrompt}
                    onChange={(event) => setEpisodePrompt(event.target.value)}
                    required
                    minLength={12}
                  />
                  <SeriesRenderSettings value={render} onChange={setRender} variant="compact" />
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button type="submit" variant="secondary" className="rounded-xl" disabled={loading}>
                      <Plus size={14} />
                      {t.seriesCreateEpisode}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      className="rounded-xl"
                      onClick={() => void loadIdeas()}
                    >
                      <Sparkles size={14} />
                      {t.seriesIdeas}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      className="rounded-xl"
                      disabled={!activeEpisode || loading}
                      onClick={() => void writeEpisode()}
                    >
                      <Wand2 size={14} />
                      {t.seriesWriteEpisode}
                    </Button>
                    <Button
                      type="button"
                      variant="brand"
                      className="ml-auto rounded-xl px-5"
                      disabled={!activeEpisode || loading}
                      onClick={() => void generateEpisode()}
                    >
                      {t.seriesGenerateEpisode}
                    </Button>
                  </div>
                </form>

                {ideas.length > 0 ? (
                  <div className="mt-5 grid gap-2 sm:grid-cols-2">
                    {ideas.map((idea) => (
                      <button
                        key={idea.title}
                        type="button"
                        onClick={() => {
                          setEpisodeTitle(idea.title);
                          setEpisodePrompt(idea.prompt);
                        }}
                        className="rounded-xl bg-[#ffffff] px-3.5 py-3 text-left ring-1 ring-[#1c1c19]/[0.06] transition-colors hover:ring-[#1c1c19]/25"
                      >
                        <p className="text-sm font-medium text-[#1c1c19]">{idea.title}</p>
                        <p className="mt-1 text-xs text-[#6b6c66]">{idea.summary}</p>
                      </button>
                    ))}
                  </div>
                ) : null}

                {activeEpisode?.script ? (
                  <div className="mt-5 rounded-xl bg-[#ffffff] p-4 ring-1 ring-[#1c1c19]/[0.06]">
                    <p className="whitespace-pre-wrap text-sm leading-6 text-[#3f403b]">
                      {activeEpisode.script}
                    </p>
                  </div>
                ) : null}

                {scenes.length > 0 ? (
                  <div className="mt-4 grid gap-2">
                    {scenes.map((scene) => (
                      <div
                        key={scene.id}
                        className="rounded-xl bg-[#ffffff] px-3.5 py-3 ring-1 ring-[#1c1c19]/[0.06]"
                      >
                        <p className="text-xs font-medium text-[#55750a]">
                          {scene.scene_number}. {scene.title}
                        </p>
                        <p className="mt-1 text-sm text-[#1c1c19]">{scene.action}</p>
                        {scene.dialogue ? (
                          <p className="mt-1 text-xs italic text-[#6b6c66]">{scene.dialogue}</p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}
              </CardContent>
              {activeEpisode?.project_id ? (
                <CardFooter className="border-t border-[#1c1c19]/[0.06] bg-transparent">
                  <Button asChild variant="secondary" className="rounded-xl">
                    <Link href={workspaceProjectHref(activeEpisode.project_id)}>
                      {t.seriesOpenFilm}
                    </Link>
                  </Button>
                </CardFooter>
              ) : null}
            </Card>
          </div>
        </TabsContent>

        {/* CONTINUITY */}
        <TabsContent value="continuity" className="mt-4">
          <Card className="rounded-2xl border-0 bg-[#f8f9f4] ring-1 ring-[#1c1c19]/[0.06]">
            <CardHeader>
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 place-items-center rounded-lg bg-[#1c1c19]/[0.06] text-[#55750a]">
                  <BookOpen size={15} />
                </span>
                <div>
                  <CardTitle className="text-base text-[#1c1c19]">{t.seriesMemory}</CardTitle>
                  <CardDescription>{t.seriesContinuity}</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Textarea
                id="series-memory"
                className="min-h-48 rounded-xl bg-[#ffffff] leading-6"
                value={memory}
                onChange={(event) => setMemory(event.target.value)}
              />
            </CardContent>
            <CardFooter className="justify-between border-t border-[#1c1c19]/[0.06] bg-transparent">
              <span className="text-xs text-[#6b6c66]">
                {memorySaved ? (
                  <span className="inline-flex items-center gap-1.5 text-[#55750a]">
                    <Check size={14} />
                    {t.seriesSaved}
                  </span>
                ) : null}
              </span>
              <Button
                variant="brand"
                className="rounded-xl px-5"
                disabled={savingMemory}
                onClick={() => void saveMemory()}
              >
                {savingMemory ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    {t.seriesSaving}
                  </>
                ) : (
                  t.seriesSaveSettings
                )}
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>

        {/* SETTINGS (2-column cinema studio layout) */}
        <TabsContent value="settings" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            {/* Main column: models & render options */}
            <Card className="rounded-2xl border-0 bg-[#f8f9f4] ring-1 ring-[#1c1c19]/[0.06]">
              <CardHeader className="border-b border-[#1c1c19]/[0.06] pb-4">
                <CardTitle className="text-lg text-[#1c1c19]">{t.seriesRenderModels}</CardTitle>
                <CardDescription>{t.seriesRenderModelsLead}</CardDescription>
              </CardHeader>
              <CardContent className="pt-5">
                <SeriesRenderSettings value={render} onChange={setRender} variant="cards" />
              </CardContent>
              <CardFooter className="flex-wrap items-center justify-between gap-3 border-t border-[#1c1c19]/[0.06] bg-[#ffffff]/70">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#6b6c66]">
                  {settingsSaved ? (
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#55750a]">
                      <Check size={14} />
                      {t.seriesSaved}
                    </span>
                  ) : (
                    <span>{t.seriesRenderLead}</span>
                  )}
                </div>
                <Button
                  variant="brand"
                  className="h-10 rounded-xl px-5"
                  disabled={savingSettings}
                  onClick={() => void saveRenderSettings()}
                >
                  {savingSettings ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      {t.seriesSaving}
                    </>
                  ) : settingsSaved ? (
                    <>
                      <Check size={14} />
                      {t.seriesSaved}
                    </>
                  ) : (
                    t.seriesSaveSettings
                  )}
                </Button>
              </CardFooter>
            </Card>

            {/* Right sidebar: Locked universe + Format selector */}
            <div className="grid h-fit gap-4">
              <Card className="overflow-hidden rounded-2xl border-0 bg-[#f8f9f4] py-0 ring-1 ring-[#1c1c19]/[0.06]">
                <div className="relative aspect-[16/9]">
                  {detail.theme === "custom" ? (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[#ffffff] text-center">
                      <Palette size={24} className="text-[#55750a]" />
                      <span className="text-xs font-medium text-[#1c1c19]">{t.seriesCustom}</span>
                    </div>
                  ) : (
                    <Image
                      src={THEME_IMAGES[(detail.theme as ThemeId) || "realistic"] ?? "/themes/realistic.jpg"}
                      alt=""
                      fill
                      className="object-cover"
                      sizes="320px"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#f8f9f4] via-transparent to-transparent" />
                  <Badge
                    variant="outline"
                    className="absolute top-2.5 right-2.5 gap-1 border-white/15 bg-black/60 text-[10px] text-white backdrop-blur-md"
                  >
                    <Lock size={10} />
                    {t.seriesLockedBadge}
                  </Badge>
                </div>
                <CardHeader className="pt-3 pb-4">
                  <CardTitle className="text-base text-[#1c1c19]">
                    {detail.theme === "custom" ? t.seriesCustom : theme.name}
                  </CardTitle>
                  <CardDescription className="text-xs leading-5">
                    {detail.custom_style ||
                      (locale === "en" ? theme.hintEn : theme.hintFr)}
                  </CardDescription>
                  <p className="pt-1 text-[11px] text-[#86877f]">{t.seriesLockedTheme}</p>
                </CardHeader>
              </Card>

              <Card className="rounded-2xl border-0 bg-[#f8f9f4] ring-1 ring-[#1c1c19]/[0.06]">
                <CardHeader className="pb-3">
                  <Label className="text-sm font-medium text-[#1c1c19]">{t.formatLabel}</Label>
                </CardHeader>
                <CardContent className="grid gap-2">
                  {formats.map((item) => {
                    const active = format === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setFormat(item.id)}
                        className={cn(
                          "flex items-center gap-3 rounded-xl bg-[#ffffff] p-2.5 text-left ring-1 hf-motion",
                          active
                            ? "bg-[#ebece7] ring-[#1c1c19]"
                            : "ring-[#1c1c19]/[0.08] hover:ring-[#1c1c19]/20",
                        )}
                      >
                        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#1c1c19]/[0.04]">
                          <span
                            className={cn(
                              "rounded-[3px] ring-1",
                              item.boxClass,
                              active
                                ? "bg-[#e1efae] ring-[#1c1c19]"
                                : "bg-[#1c1c19]/[0.04] ring-[#1c1c19]/30",
                            )}
                          />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-[#1c1c19]">{item.label}</p>
                          <p className="text-[11px] text-[#6b6c66]">{item.hint}</p>
                        </div>
                        {active ? <Check size={14} className="shrink-0 text-[#55750a]" /> : null}
                      </button>
                    );
                  })}
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
