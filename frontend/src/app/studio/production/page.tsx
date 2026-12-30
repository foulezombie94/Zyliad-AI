"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Coins } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { StudioCanvas } from "@/components/StudioCanvas";
import { StudioCategoryFrame } from "@/components/StudioCategoryFrame";
import { workspaceProjectHref } from "@/components/workspace/workspaceNav";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ThemePicker } from "@/components/ThemePicker";
import { readStoredTheme, storeTheme, themeById, type ThemeId } from "@/lib/themes";
import { api } from "@/lib/api";
import { blobToDataUrl, clearCustomMusic, readCustomMusic } from "@/lib/musicStore";
import { takeHomeDraft } from "@/lib/homeDraft";
import { readVideoPhotoRaw, writeVideoPhotoRaw } from "@/lib/videoPhoto";
import type { Generation, Project } from "@/lib/types";
import { cn } from "@/lib/utils";

const formats = [
  ["vertical", "9:16"],
  ["horizontal", "16:9"],
  ["square", "1:1"],
] as const;

export default function ProductionPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-[#6b6c66]">...</div>}>
      <ProductionForm />
    </Suspense>
  );
}

function ProductionForm() {
  const router = useRouter();
  const search = useSearchParams();
  const { locale, t } = useLanguage();
  const [prompt, setPrompt] = useState(search.get("prompt") ?? "");
  const [format, setFormat] = useState<(typeof formats)[number][0]>(
    (search.get("format") as (typeof formats)[number][0]) || "vertical",
  );
  const [theme, setTheme] = useState<ThemeId>(themeById(search.get("theme")).id);
  const requestedDuration = Number(search.get("duration"));
  const allowedDurations = [18, 24, 30, 48, 60];
  const durationSeconds = allowedDurations.includes(requestedDuration)
    ? requestedDuration
    : 30;
  const requestedQuality = search.get("quality");
  const qualityLabel =
    requestedQuality === "480p" || requestedQuality === "720p" || requestedQuality === "1080p"
      ? requestedQuality
      : "1080p";
  const castNames = (search.get("characters") ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const imageModel = search.get("image_model");
  const [videoModel, setVideoModel] = useState(search.get("model"));
  const musicEnabled = search.get("music") !== "0";
  const fromFullVideo = search.get("mode") === "full";
  const fromSimpleVideo = search.get("mode") === "simple";
  const [referencePhoto, setReferencePhoto] = useState<string | null>(null);
  const [customMusic, setCustomMusic] = useState<{ base64: string; mime: string; name: string } | null>(null);

  useEffect(() => {
    if (search.get("mode") === "simple") return;
    if (!search.get("theme")) setTheme(readStoredTheme());
  }, [search]);

  useEffect(() => {
    const draft = takeHomeDraft();
    if (!draft) return;
    if (draft.text.trim()) setPrompt(draft.text);
    if (draft.model) setVideoModel(draft.model);
    const attachment = draft.attachment;
    if (!attachment?.base64) return;
    const raw = JSON.stringify({
      base64: attachment.base64,
      mime: attachment.type,
      name: attachment.name,
    });
    void writeVideoPhotoRaw(raw)
      .then(() => {
        setReferencePhoto(
          attachment.base64!.startsWith("data:")
            ? attachment.base64!
            : `data:${attachment.type || "image/jpeg"};base64,${attachment.base64}`,
        );
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (search.get("photo") !== "1") {
      return;
    }
    void readVideoPhotoRaw()
      .then((raw) => {
        if (!raw) {
          setReferencePhoto(null);
          return;
        }
        const parsed = JSON.parse(raw) as { base64?: string; mime?: string };
        if (!parsed.base64) {
          setReferencePhoto(null);
          return;
        }
        setReferencePhoto(
          parsed.base64.startsWith("data:")
            ? parsed.base64
            : `data:${parsed.mime || "image/jpeg"};base64,${parsed.base64}`,
        );
      })
      .catch(() => setReferencePhoto(null));
  }, [search]);

  useEffect(() => {
    if (search.get("music_file") !== "1") {
      setCustomMusic(null);
      return;
    }
    void readCustomMusic()
      .then(async (stored) => {
        if (!stored) {
          setCustomMusic(null);
          return;
        }
        const base64 = await blobToDataUrl(stored.blob);
        setCustomMusic({
          base64,
          mime: stored.mime || "audio/mpeg",
          name: stored.name || "musique",
        });
      })
      .catch(() => setCustomMusic(null));
  }, [search]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeStep, setActiveStep] = useState(0);

  const formatLabel = formats.find(([value]) => value === format)?.[1] ?? "9:16";
  const steps = [
    ["01", t.productionStepStory, t.productionStory],
    ["02", t.productionStepShots, t.productionShots],
    ["03", t.productionStepExport, t.productionExport],
  ] as const;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const project = await api<Project>("/v1/projects", {
        method: "POST",
        body: JSON.stringify({
          title: prompt.slice(0, 48) || t.productionTitle,
          prompt,
          format,
          duration_seconds: durationSeconds,
          theme: fromSimpleVideo ? undefined : theme,
        }),
      });
      const generation = await api<Generation>(
        `/v1/projects/${project.id}/generate`,
        {
          method: "POST",
          body: JSON.stringify({
            image_model: imageModel || undefined,
            video_model: videoModel || undefined,
            music: fromFullVideo ? musicEnabled : undefined,
            music_base64: fromFullVideo && musicEnabled ? customMusic?.base64 : undefined,
            music_mime: fromFullVideo && musicEnabled ? customMusic?.mime : undefined,
          }),
        },
      );
      await clearCustomMusic().catch(() => undefined);
      router.push(workspaceProjectHref(project.id, generation.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setLoading(false);
    }
  }

  return (
    <StudioCategoryFrame
      title={t.productionTitle}
      badges={[t.productionFullPipeline, formatLabel]}
      canvas={
        <StudioCanvas label={t.pipeline} meta={prompt.trim() || t.productionCanvasEmpty}>
          <div className="w-[980px]">
            <div className="mb-2 flex items-center gap-2 px-0.5">
              <span className="text-[11px] text-[#6b6c66]">03</span>
              <span className="text-[12px] text-[#1c1c19]">{t.productionHero}</span>
              <span className="text-[11px] text-[#6b6c66]">
                {formatLabel} · {durationSeconds}s · {qualityLabel}
                {castNames.length > 0 ? ` · ${castNames.join(", ")}` : ""}
              </span>
            </div>

            <div data-canvas-ui className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-stretch gap-3">
              {steps.map(([num, title, text], index) => (
                <div key={num} className="contents">
                  <button
                    type="button"
                    onClick={() => setActiveStep(index)}
                    className={cn(
                      "flex min-h-[280px] flex-col rounded-md bg-[#ffffff] p-5 text-left shadow-[0_12px_32px_rgba(28,28,25,0.08)] ring-1 ring-[#1c1c19]/[0.08] transition-colors",
                      activeStep === index && "ring-2 ring-[#1c1c19]",
                    )}
                  >
                    <span className="font-mono text-[11px] text-[#6b6c66]">{num}</span>
                    <h3 className="mt-3 text-lg font-medium text-[#1c1c19]">{title}</h3>
                    <p className="mt-2 text-sm leading-6 text-[#6b6c66]">{text}</p>
                    <div className="mt-auto rounded-md bg-[#ffffff] px-3 py-2 text-xs text-[#6b6c66]">
                      {index === 0 && (prompt.trim() || t.storyCanvasEmpty)}
                      {index === 1 && t.productionStepShots}
                      {index === 2 && t.productionStepExport}
                    </div>
                  </button>
                  {index < steps.length - 1 ? (
                    <div className="flex items-center">
                      <span className="h-px w-8 bg-[#1c1c19]/15" />
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </StudioCanvas>
      }
      inspector={
        <form onSubmit={onSubmit}>
          <Card className="rounded-2xl bg-[#f8f9f4] ring-[#1c1c19]/[0.08]">
            <CardHeader>
              <CardTitle className="text-[#1c1c19]">{t.productionSettings}</CardTitle>
              <CardDescription>{t.productionBody}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {!fromSimpleVideo ? (
                <ThemePicker
                  value={theme}
                  onChange={(id) => {
                    setTheme(id);
                    storeTheme(id);
                  }}
                />
              ) : null}
              {referencePhoto ? (
                <div className="overflow-hidden rounded-xl bg-[#ffffff] ring-1 ring-[#1c1c19]/[0.08]">
                  <img src={referencePhoto} alt="" className="max-h-36 w-full object-contain" />
                  <p className="border-t border-[#1c1c19]/[0.06] px-3 py-2 text-[11px] text-[#6b6c66]">
                    {locale === "en" ? "Reference photo" : "Photo de référence"}
                  </p>
                </div>
              ) : null}
              {fromFullVideo ? (
                <div className="flex flex-wrap gap-1.5">
                  {imageModel ? (
                    <span className="rounded-full bg-[#1c1c19]/[0.07] px-2 py-0.5 text-[11px] text-[#1c1c19]">
                      {imageModel}
                    </span>
                  ) : null}
                  {videoModel ? (
                    <span className="rounded-full bg-[#1c1c19]/[0.07] px-2 py-0.5 text-[11px] text-[#1c1c19]">
                      {videoModel}
                    </span>
                  ) : null}
                  <span className="rounded-full bg-[#1c1c19]/[0.07] px-2 py-0.5 text-[11px] text-[#1c1c19]">
                    {musicEnabled
                      ? locale === "en"
                        ? "Music on"
                        : "Musique activée"
                      : locale === "en"
                        ? "Music off"
                        : "Musique coupée"}
                  </span>
                  {customMusic ? (
                    <span className="rounded-full bg-[#1c1c19]/[0.07] px-2 py-0.5 text-[11px] text-[#1c1c19]">
                      {customMusic.name}
                    </span>
                  ) : null}
                </div>
              ) : null}
              {castNames.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#ffffff] px-3 py-2 ring-1 ring-[#1c1c19]/14">
                  <span className="text-[11px] font-medium text-[#55750a]">Casting:</span>
                  {castNames.map((name) => (
                    <span
                      key={name}
                      className="rounded-full bg-[#1c1c19]/[0.07] px-2 py-0.5 text-[11px] text-[#1c1c19]"
                    >
                      {name}
                    </span>
                  ))}
                </div>
              ) : null}
              <div className="flex flex-col gap-2">
                <Label htmlFor="production-prompt">{t.prompt}</Label>
                <Textarea
                  id="production-prompt"
                  className="min-h-32 resize-none"
                  placeholder={t.promptPlaceholder}
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  required
                  minLength={12}
                />
                <p className="text-xs text-[#6b6c66]">{t.videoPromptHint}</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="production-format">{t.aspectRatio}</Label>
                  <Select
                    value={format}
                    onValueChange={(value) =>
                      setFormat(value as (typeof formats)[number][0])
                    }
                  >
                    <SelectTrigger id="production-format" aria-label={t.aspectRatio} className="h-10 w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      <SelectGroup>
                        {formats.map(([value, label]) => (
                          <SelectItem key={value} value={value}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-2">
                  <Label>{t.duration}</Label>
                  <div className="flex h-10 items-center rounded-lg border border-[#1c1c19]/10 px-3 text-sm text-[#1c1c19]">
                    {durationSeconds}s
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <Label>{t.quality}</Label>
                  <div className="flex h-10 items-center rounded-lg border border-[#1c1c19]/10 px-3 text-sm text-[#1c1c19]">
                    {qualityLabel}
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <Label>{t.pipeline}</Label>
                  <div className="flex h-10 items-center rounded-lg border border-[#1c1c19]/10 px-3 text-sm text-[#1c1c19]">
                    {t.productionFullPipeline}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-[#ffffff] p-3 ring-1 ring-[#1c1c19]/[0.06]">
                <p className="text-sm text-[#1c1c19]">{steps[activeStep][1]}</p>
                <p className="mt-1 text-sm leading-6 text-[#6b6c66]">{steps[activeStep][2]}</p>
              </div>

              {error ? <p className="text-sm text-[#d3182a]">{error}</p> : null}
            </CardContent>
            <CardFooter className="border-[#1c1c19]/[0.06] bg-transparent">
              <Button
                type="submit"
                variant="brand"
                disabled={loading || prompt.trim().length < 12}
                className="h-11 w-full rounded-xl"
              >
                {loading ? (
                  t.generating
                ) : (
                  <>
                    {t.generate}
                    <Coins size={14} strokeWidth={1.9} />
                    24
                  </>
                )}
              </Button>
            </CardFooter>
          </Card>
        </form>
      }
    />
  );
}
