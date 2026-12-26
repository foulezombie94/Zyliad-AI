"use client";

import Image from "next/image";
import { FormEvent, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Film,
  Image as ImageIcon,
  Loader2,
  Palette,
  Sparkles,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { PipelineModelMark } from "@/components/PipelineModelMark";
import { SeriesModelCard } from "@/components/SeriesRenderSettings";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import {
  DEFAULT_PIPELINE,
  PIPELINE_MODELS,
  pipelineModel,
} from "@/lib/pipeline-models";
import { SERIES_VIDEO_THEMES, THEME_IMAGES, themeById, type ThemeId } from "@/lib/themes";
import type { Series } from "@/lib/types";
import { cn } from "@/lib/utils";

type SeriesFormat = "vertical" | "horizontal" | "square";

const TOTAL_STEPS = 4;

export function SeriesCreateDialog({
  open,
  onOpenChange,
  onCreated,
  initialTheme,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (series: Series) => void;
  initialTheme?: ThemeId;
}) {
  const { locale, t } = useLanguage();
  const [step, setStep] = useState(1);
  const [theme, setTheme] = useState<ThemeId>(initialTheme ?? "fruit");
  const [custom, setCustom] = useState(false);
  const [customStyle, setCustomStyle] = useState("");
  const [title, setTitle] = useState("");
  const [logline, setLogline] = useState("");
  const [format, setFormat] = useState<SeriesFormat>("vertical");
  const [imageModel, setImageModel] = useState(DEFAULT_PIPELINE.image);
  const [videoModel, setVideoModel] = useState(DEFAULT_PIPELINE.video);
  const [subtitles, setSubtitles] = useState(true);
  const [music, setMusic] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [createdSeries, setCreatedSeries] = useState<Series | null>(null);
  const redirectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimer.current) clearTimeout(redirectTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setTheme(initialTheme ?? "fruit");
    setCustom(false);
  }, [open, initialTheme]);

  function resetWizard() {
    if (redirectTimer.current) {
      clearTimeout(redirectTimer.current);
      redirectTimer.current = null;
    }
    setStep(1);
    setTheme(initialTheme ?? "fruit");
    setCustom(false);
    setCustomStyle("");
    setTitle("");
    setLogline("");
    setFormat("vertical");
    setImageModel(DEFAULT_PIPELINE.image);
    setVideoModel(DEFAULT_PIPELINE.video);
    setSubtitles(true);
    setMusic(true);
    setError(null);
    setLoading(false);
    setCreatedSeries(null);
  }

  function handleOpenChange(next: boolean) {
    if (!next && loading) return;
    if (!next) {
      resetWizard();
    }
    onOpenChange(next);
  }

  const steps = [
    { id: 1, label: t.seriesStepStyle, icon: Palette },
    { id: 2, label: t.seriesStepIdentity, icon: Sparkles },
    { id: 3, label: t.seriesStepModels, icon: Film },
    { id: 4, label: t.seriesStepReview, icon: CheckCircle2 },
  ];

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
      boxClass: "h-7 w-4",
    },
    {
      id: "horizontal",
      label: t.seriesFormatHorizontal,
      hint: t.seriesFormatHorizontalHint,
      boxClass: "h-4 w-7",
    },
    {
      id: "square",
      label: t.seriesFormatSquare,
      hint: t.seriesFormatSquareHint,
      boxClass: "h-6 w-6",
    },
  ];

  function validateStep(current: number): string | null {
    if (current === 1 && custom && customStyle.trim().length < 2) {
      return t.seriesCustomError;
    }
    if (current === 2 && title.trim().length < 2) {
      return t.seriesNameError;
    }
    return null;
  }

  function goNext() {
    const validationError = validateStep(step);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    setStep((prev) => Math.min(TOTAL_STEPS, prev + 1));
  }

  function goBack() {
    setError(null);
    setStep((prev) => Math.max(1, prev - 1));
  }

  function jumpToStep(target: number) {
    if (target === step || createdSeries) return;
    if (target < step) {
      setError(null);
      setStep(target);
      return;
    }
    for (let index = step; index < target; index += 1) {
      const validationError = validateStep(index);
      if (validationError) {
        setStep(index);
        setError(validationError);
        return;
      }
    }
    setError(null);
    setStep(target);
  }

  async function createSeries() {
    const styleErr = validateStep(1);
    if (styleErr) {
      setStep(1);
      setError(styleErr);
      return;
    }
    const nameErr = validateStep(2);
    if (nameErr) {
      setStep(2);
      setError(nameErr);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const created = await api<Series>("/v1/series", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          logline: logline.trim(),
          theme: custom ? "custom" : theme,
          custom_style: custom ? customStyle.trim() : undefined,
          format,
          image_model: imageModel,
          video_model: videoModel,
          subtitles,
          music,
        }),
      });
      setCreatedSeries(created);
      redirectTimer.current = setTimeout(() => {
        onCreated(created);
      }, 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (step < TOTAL_STEPS) {
      goNext();
      return;
    }
    void createSeries();
  }

  const selectedTheme = themeById(theme);
  const selectedImageModel = pipelineModel("image", imageModel);
  const selectedVideoModel = pipelineModel("video", videoModel);
  const selectedFormat = formats.find((item) => item.id === format) ?? formats[0];
  const progressPercent = (step / TOTAL_STEPS) * 100;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        overlayClassName="bg-black/70"
        className="flex max-h-[calc(100vh-1.5rem)] w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden border-[#1c1c19]/10 bg-[#ffffff] p-0 text-[#1c1c19] supports-[height:100dvh]:max-h-[calc(100dvh-1.5rem)] sm:max-w-4xl"
      >
        {/* Pinned Header */}
        <DialogHeader className="shrink-0 gap-1.5 px-4 pt-4 pb-3 sm:px-5 sm:pt-4">
          <div className="flex items-center justify-between gap-2 pr-8">
            <DialogTitle className="text-base font-semibold text-[#1c1c19] sm:text-lg">
              {t.seriesCreate}
            </DialogTitle>
            {!createdSeries ? (
              <Badge
                variant="outline"
                className="border-[#1c1c19]/10 bg-[#1c1c19]/[0.04] text-[11px] text-[#55564f]"
              >
                {t.seriesStepCounter} {step}/{TOTAL_STEPS}
              </Badge>
            ) : null}
          </div>
          <DialogDescription className="text-xs text-[#6b6c66] sm:text-sm">
            {createdSeries
              ? t.seriesCreatedLead
              : step === 1
                ? t.seriesChooseStyleLead
                : step === 2
                  ? t.seriesIdentityLead
                  : step === 3
                    ? t.seriesModelsLead
                    : t.seriesReviewLead}
          </DialogDescription>
        </DialogHeader>

        {createdSeries ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
            <div className="flex w-full max-w-md flex-col items-center rounded-2xl bg-[#ffffff] px-6 py-8 ring-1 ring-[#1c1c19]/18">
              <span className="grid size-14 place-items-center rounded-2xl bg-[#eaf3c4] text-[#55750a]">
                <CheckCircle2 size={30} />
              </span>
              <h3 className="mt-4 text-lg font-semibold text-[#1c1c19]">{t.seriesCreatedTitle}</h3>
              <p className="mt-1 text-sm text-[#55564f]">{createdSeries.title}</p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs text-[#6b6c66]">
                <Badge variant="outline" className="border-[#1c1c19]/10 text-[#55564f]">
                  {selectedImageModel.name}
                </Badge>
                <Badge variant="outline" className="border-[#1c1c19]/10 text-[#55564f]">
                  {selectedVideoModel.name}
                </Badge>
                <Badge variant="outline" className="border-[#1c1c19]/10 text-[#55564f]">
                  {selectedFormat.label}
                </Badge>
              </div>
              <Button
                type="button"
                variant="brand"
                className="mt-6 rounded-xl px-5"
                onClick={() => {
                  if (redirectTimer.current) clearTimeout(redirectTimer.current);
                  onCreated(createdSeries);
                }}
              >
                {t.seriesOpenNow}
                <ArrowRight size={14} />
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
            {/* Pinned Stepper */}
            <div className="shrink-0 grid gap-2 px-4 pb-3 sm:px-5">
              <div className="grid grid-cols-4 gap-1.5">
                {steps.map((item) => {
                  const Icon = item.icon;
                  const active = step === item.id;
                  const done = step > item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={active ? "step" : undefined}
                      onClick={() => jumpToStep(item.id)}
                      className={cn(
                        "flex items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-left ring-1 hf-motion sm:justify-start sm:gap-2 sm:px-2.5 sm:py-2",
                        active
                          ? "bg-[#ebece7] text-[#1c1c19] ring-[#1c1c19]"
                          : done
                            ? "bg-[#ffffff] text-[#1c1c19] ring-[#1c1c19]/15 hover:ring-[#1c1c19]/30"
                            : "bg-[#ffffff]/80 text-[#6b6c66] ring-[#1c1c19]/[0.06] hover:text-[#1c1c19]",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-semibold",
                          active
                            ? "bg-[#d1fe17] text-black"
                            : done
                              ? "bg-[#e1efae] text-[#55750a]"
                              : "bg-[#1c1c19]/[0.06] text-[#6b6c66]",
                        )}
                      >
                        {done ? <Check size={11} strokeWidth={3} /> : item.id}
                      </span>
                      <span className="hidden truncate text-xs font-medium sm:inline">
                        {item.label}
                      </span>
                      <span className="sr-only sm:hidden">{item.label}</span>
                      <Icon size={12} className="shrink-0 opacity-60 sm:hidden" />
                    </button>
                  );
                })}
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-[#1c1c19]/[0.06]">
                <div
                  className="h-full rounded-full bg-[#d1fe17] transition-[width] duration-300 ease-out"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            {/* Body (compact enough to fit without scrolling; scrolls only if viewport is ultra-short) */}
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3 sm:px-5">
              {/* Step 1: Visual universe */}
              {step === 1 ? (
                <div className="grid gap-2.5">
                  <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 sm:gap-2">
                    {SERIES_VIDEO_THEMES.map((item) => {
                      const isSelected = !custom && theme === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={isSelected}
                          title={locale === "en" ? item.hintEn : item.hintFr}
                          onClick={() => {
                            setCustom(false);
                            setTheme(item.id);
                            setError(null);
                          }}
                          className={cn(
                            "group relative overflow-hidden rounded-xl text-left ring-1 hf-motion",
                            isSelected
                              ? "ring-[#1c1c19]"
                              : "ring-[#1c1c19]/[0.08] hover:ring-[#1c1c19]/25",
                          )}
                        >
                          <div className="relative aspect-[16/10] sm:aspect-[16/9]">
                            <Image
                              src={THEME_IMAGES[item.id]}
                              alt=""
                              fill
                              quality={75}
                              className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                              sizes="(max-width: 640px) 30vw, 190px"
                            />
                            {isSelected ? (
                              <span className="absolute top-1.5 right-1.5 grid size-4 place-items-center rounded-full bg-[#d1fe17] text-black sm:size-5">
                                <Check size={11} strokeWidth={3} />
                              </span>
                            ) : null}
                          </div>
                          <div className="bg-[#ffffff] px-1.5 py-1 sm:px-2 sm:py-1.5">
                            <p className="truncate text-[10px] font-medium text-[#1c1c19] sm:text-xs">
                              {item.name}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      aria-pressed={custom}
                      onClick={() => {
                        setCustom(true);
                        setError(null);
                      }}
                      className={cn(
                        "flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-xl bg-[#ffffff] px-2 text-center ring-1 hf-motion sm:min-h-[96px] sm:gap-1.5",
                        custom
                          ? "bg-[#ebece7] text-[#1c1c19] ring-[#1c1c19]"
                          : "text-[#55564f] ring-[#1c1c19]/[0.08] hover:ring-[#1c1c19]/25",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-7 place-items-center rounded-lg sm:size-8",
                          custom ? "bg-[#d1fe17] text-black" : "bg-[#1c1c19]/[0.06] text-[#55750a]",
                        )}
                      >
                        <Palette size={14} />
                      </span>
                      <p className="text-[10px] font-medium text-[#1c1c19] sm:text-xs">
                        {t.seriesCustom}
                      </p>
                    </button>
                  </div>

                  {custom ? (
                    <div className="grid gap-1.5 rounded-xl bg-[#ffffff] p-2.5 ring-1 ring-[#1c1c19]/[0.08]">
                      <Label htmlFor="series-custom" className="text-xs">
                        {t.seriesCustom}
                      </Label>
                      <Input
                        id="series-custom"
                        value={customStyle}
                        placeholder={t.seriesCustomPlaceholder}
                        onChange={(event) => {
                          setCustomStyle(event.target.value);
                          if (error) setError(null);
                        }}
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Step 2: Identity & format */}
              {step === 2 ? (
                <div className="grid gap-3.5">
                  <div className="grid gap-1.5">
                    <Label htmlFor="series-title">{t.seriesName}</Label>
                    <Input
                      id="series-title"
                      value={title}
                      placeholder={t.seriesNamePlaceholder}
                      autoFocus
                      onChange={(event) => {
                        setTitle(event.target.value);
                        if (error) setError(null);
                      }}
                      minLength={2}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="series-logline">{t.seriesLogline}</Label>
                    <Textarea
                      id="series-logline"
                      className="min-h-20 resize-none sm:min-h-24"
                      value={logline}
                      placeholder={t.seriesLoglinePlaceholder}
                      onChange={(event) => setLogline(event.target.value)}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label>{t.formatLabel}</Label>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {formats.map((item) => {
                        const active = format === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setFormat(item.id)}
                            className={cn(
                              "flex items-center gap-3 rounded-xl bg-[#ffffff] p-2.5 text-left ring-1 hf-motion sm:p-3",
                              active
                                ? "bg-[#ebece7] ring-[#1c1c19]"
                                : "ring-[#1c1c19]/[0.08] hover:ring-[#1c1c19]/20",
                            )}
                          >
                            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#1c1c19]/[0.04] sm:size-10">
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
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-[#1c1c19]">{item.label}</p>
                              <p className="mt-0.5 text-[11px] text-[#6b6c66]">{item.hint}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Step 3: Photo & Video model selection (compact fit) */}
              {step === 3 ? (
                <div className="grid gap-3">
                  <div className="grid gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-[#1c1c19]/[0.06] text-[#55750a]">
                          <ImageIcon size={13} />
                        </span>
                        <h3 className="text-xs font-medium text-[#1c1c19] sm:text-sm">
                          {t.seriesPhotoModel}
                        </h3>
                        <span className="hidden text-[11px] text-[#6b6c66] md:inline">
                          · {t.seriesPhotoModelHint}
                        </span>
                      </div>
                      <Badge
                        variant="outline"
                        className="shrink-0 border-[#1c1c19]/25 bg-[#eaf3c4] text-[10px] text-[#55750a] sm:text-[11px]"
                      >
                        {selectedImageModel.name}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 min-[360px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
                      {PIPELINE_MODELS.image.map((model) => (
                        <SeriesModelCard
                          key={model.id}
                          model={model}
                          compact
                          selected={imageModel === model.id}
                          locale={locale}
                          creditsUnit={t.seriesCreditsUnit}
                          onSelect={() => setImageModel(model.id)}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="grid gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-[#1c1c19]/[0.06] text-[#55750a]">
                          <Film size={13} />
                        </span>
                        <h3 className="text-xs font-medium text-[#1c1c19] sm:text-sm">
                          {t.seriesVideoModel}
                        </h3>
                        <span className="hidden text-[11px] text-[#6b6c66] md:inline">
                          · {t.seriesVideoModelHint}
                        </span>
                      </div>
                      <Badge
                        variant="outline"
                        className="shrink-0 border-[#1c1c19]/25 bg-[#eaf3c4] text-[10px] text-[#55750a] sm:text-[11px]"
                      >
                        {selectedVideoModel.name}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 min-[360px]:grid-cols-2 sm:grid-cols-3">
                      {PIPELINE_MODELS.video.map((model) => (
                        <SeriesModelCard
                          key={model.id}
                          model={model}
                          compact
                          selected={videoModel === model.id}
                          locale={locale}
                          creditsUnit={t.seriesCreditsUnit}
                          onSelect={() => setVideoModel(model.id)}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Step 4: Audio options & Summary */}
              {step === 4 ? (
                <div className="grid gap-3">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-[#ffffff] px-3 py-2.5 ring-1 ring-[#1c1c19]/[0.08]">
                      <div>
                        <p className="text-xs font-medium text-[#1c1c19] sm:text-sm">
                          {t.seriesSubtitles}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#6b6c66]">
                          {t.seriesSubtitlesHint}
                        </p>
                      </div>
                      <Switch
                        checked={subtitles}
                        onCheckedChange={setSubtitles}
                        aria-label={t.seriesSubtitles}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-[#ffffff] px-3 py-2.5 ring-1 ring-[#1c1c19]/[0.08]">
                      <div>
                        <p className="text-xs font-medium text-[#1c1c19] sm:text-sm">
                          {t.seriesMusic}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#6b6c66]">{t.seriesMusicHint}</p>
                      </div>
                      <Switch
                        checked={music}
                        onCheckedChange={setMusic}
                        aria-label={t.seriesMusic}
                      />
                    </div>
                  </div>

                  <div className="overflow-hidden rounded-2xl bg-[#ffffff] ring-1 ring-[#1c1c19]/[0.08]">
                    <div className="flex flex-col gap-3 p-3.5 sm:flex-row sm:gap-4 sm:p-4">
                      <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden rounded-xl bg-[#f8f9f4] sm:aspect-[16/10] sm:w-44">
                        {custom ? (
                          <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-3 text-center">
                            <Palette size={20} className="text-[#55750a]" />
                            <span className="text-xs font-medium text-[#1c1c19]">{t.seriesCustom}</span>
                          </div>
                        ) : (
                          <Image
                            src={THEME_IMAGES[theme]}
                            alt=""
                            fill
                            className="object-cover"
                            sizes="180px"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div>
                          <h3 className="truncate text-sm font-semibold text-[#1c1c19] sm:text-base">
                            {title.trim()}
                          </h3>
                          {logline.trim() ? (
                            <p className="mt-0.5 line-clamp-2 text-xs text-[#6b6c66]">
                              {logline.trim()}
                            </p>
                          ) : null}
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div className="rounded-lg bg-[#1c1c19]/[0.03] px-2.5 py-1.5">
                            <p className="text-[10px] uppercase tracking-wider text-[#6b6c66]">
                              {t.seriesSummaryStyle}
                            </p>
                            <p className="mt-0.5 truncate font-medium text-[#1c1c19]">
                              {custom ? customStyle.trim() || t.seriesCustom : selectedTheme.name}
                            </p>
                          </div>
                          <div className="rounded-lg bg-[#1c1c19]/[0.03] px-2.5 py-1.5">
                            <p className="text-[10px] uppercase tracking-wider text-[#6b6c66]">
                              {t.seriesSummaryFormat}
                            </p>
                            <p className="mt-0.5 font-medium text-[#1c1c19]">
                              {selectedFormat.label}
                            </p>
                          </div>
                          <div className="rounded-lg bg-[#1c1c19]/[0.03] px-2.5 py-1.5">
                            <p className="text-[10px] uppercase tracking-wider text-[#6b6c66]">
                              {t.seriesPhotoModel}
                            </p>
                            <div className="mt-1 flex items-center gap-2">
                              <PipelineModelMark
                                model={selectedImageModel}
                                className="size-5 rounded-md"
                              />
                              <span className="truncate font-medium text-[#1c1c19]">
                                {selectedImageModel.name}
                              </span>
                            </div>
                          </div>
                          <div className="rounded-lg bg-[#1c1c19]/[0.03] px-2.5 py-1.5">
                            <p className="text-[10px] uppercase tracking-wider text-[#6b6c66]">
                              {t.seriesVideoModel}
                            </p>
                            <div className="mt-1 flex items-center gap-2">
                              <PipelineModelMark
                                model={selectedVideoModel}
                                className="size-5 rounded-md"
                              />
                              <span className="truncate font-medium text-[#1c1c19]">
                                {selectedVideoModel.name}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className="border-[#1c1c19]/10 text-[10px] text-[#55564f] sm:text-[11px]"
                          >
                            {t.seriesSubtitles}: {subtitles ? t.seriesEnabled : t.seriesDisabled}
                          </Badge>
                          <Badge
                            variant="outline"
                            className="border-[#1c1c19]/10 text-[10px] text-[#55564f] sm:text-[11px]"
                          >
                            {t.seriesMusic}: {music ? t.seriesEnabled : t.seriesDisabled}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}

              {error ? <p className="mt-2 text-xs text-[#d3182a] sm:text-sm">{error}</p> : null}
            </div>

            {/* Pinned Footer — always accessible without scrolling on PC & mobile */}
            <DialogFooter className="m-0 shrink-0 flex-row items-center justify-between gap-2 rounded-b-xl border-t border-[#1c1c19]/[0.08] bg-[#ffffff] px-4 py-3 sm:justify-between sm:px-5">
              <Button
                type="button"
                variant="outline"
                className="h-9 rounded-xl border-[#1c1c19]/10 bg-transparent px-4 text-[#1c1c19] hover:bg-[#1c1c19]/[0.06]"
                onClick={step === 1 ? () => handleOpenChange(false) : goBack}
                disabled={loading}
              >
                {step === 1 ? (
                  t.cancelGeneration
                ) : (
                  <>
                    <ArrowLeft size={14} />
                    {t.seriesBack}
                  </>
                )}
              </Button>

              {step < TOTAL_STEPS ? (
                <Button
                  key="wizard-next"
                  type="button"
                  variant="brand"
                  className="h-9 rounded-xl px-5"
                  onClick={goNext}
                >
                  {t.seriesNext}
                  <ArrowRight size={14} />
                </Button>
              ) : (
                <Button
                  key="wizard-create"
                  type="button"
                  variant="brand"
                  className="h-9 rounded-xl px-5"
                  disabled={loading}
                  onClick={() => void createSeries()}
                >
                  {loading ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      {t.seriesCreating}
                    </>
                  ) : (
                    <>
                      <Check size={14} />
                      {t.seriesCreate}
                    </>
                  )}
                </Button>
              )}
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
