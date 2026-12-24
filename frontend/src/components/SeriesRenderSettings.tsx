"use client";

import { Check, Captions, Film, Image as ImageIcon, Music } from "lucide-react";
import { PipelineModelMark } from "@/components/PipelineModelMark";
import { useLanguage } from "@/components/LanguageProvider";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { PIPELINE_MODELS, pipelineModel, type PipelineModel } from "@/lib/pipeline-models";
import { cn } from "@/lib/utils";

export type SeriesRenderSelection = {
  image_model: string;
  video_model: string;
  subtitles: boolean;
  music: boolean;
};

export function QualityDots({ value, inverted = false }: { value: number; inverted?: boolean }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`Qualité ${value}/5`}>
      {Array.from({ length: 5 }).map((_, index) => (
        <span
          key={index}
          className={cn(
            "size-1.5 rounded-full",
            index < value
              ? inverted
                ? "bg-black"
                : "bg-[#d1fe17]"
              : inverted
                ? "bg-black/20"
                : "bg-white/15",
          )}
        />
      ))}
    </span>
  );
}

export function SeriesModelCard({
  model,
  selected,
  locale,
  creditsUnit,
  compact = false,
  onSelect,
}: {
  model: PipelineModel;
  selected: boolean;
  locale: string;
  creditsUnit: string;
  compact?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "group relative flex items-start rounded-xl bg-[#101114] text-left ring-1 transition-all",
        compact ? "gap-2 p-2 sm:gap-2.5 sm:p-2.5" : "gap-3 p-3",
        selected
          ? "bg-[#191d13] ring-[#d1fe17]"
          : "ring-white/[0.08] hover:bg-[#15181b] hover:ring-white/20",
      )}
    >
      <PipelineModelMark
        model={model}
        className={cn(
          "mt-0.5 rounded-lg ring-1",
          compact ? "size-7 sm:size-8" : "size-9",
          selected ? "ring-[#d1fe17]/40" : "ring-white/[0.08]",
        )}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1.5">
          <span
            className={cn(
              "truncate font-medium text-white",
              compact ? "text-xs sm:text-[13px]" : "text-sm",
            )}
          >
            {model.name}
          </span>
          <span
            className={cn(
              "inline-flex shrink-0 items-center justify-center rounded-full ring-1 transition-colors",
              compact ? "size-3.5" : "size-4",
              selected
                ? "bg-[#d1fe17] text-black ring-[#d1fe17]"
                : "bg-transparent text-transparent ring-white/20",
            )}
          >
            <Check size={compact ? 9 : 10} strokeWidth={3} />
          </span>
        </div>
        <p
          className={cn(
            "text-[#828282]",
            compact ? "mt-0.5 line-clamp-1 text-[10px] sm:text-[11px]" : "mt-0.5 line-clamp-2 text-xs",
          )}
        >
          {locale === "en" ? model.hintEn : model.hintFr}
        </p>
        <div className={cn("flex items-center justify-between gap-1.5", compact ? "mt-1.5" : "mt-2")}>
          <QualityDots value={model.quality} />
          <Badge
            variant="outline"
            className="border-white/10 bg-white/[0.03] px-1.5 py-0 text-[10px] font-medium text-[#b8b8b8]"
          >
            {model.cost} {creditsUnit}
          </Badge>
        </div>
      </div>
    </button>
  );
}

export function SeriesRenderSettings({
  value,
  onChange,
  variant = "compact",
}: {
  value: SeriesRenderSelection;
  onChange: (next: SeriesRenderSelection) => void;
  variant?: "compact" | "cards";
}) {
  const { locale, t } = useLanguage();
  const selectedImage = pipelineModel("image", value.image_model);
  const selectedVideo = pipelineModel("video", value.video_model);

  if (variant === "cards") {
    return (
      <div className="grid gap-6">
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/[0.06] text-[#d1fe17]">
                <ImageIcon size={15} />
              </span>
              <div>
                <h3 className="text-sm font-medium text-white">{t.seriesPhotoModel}</h3>
                <p className="text-xs text-[#828282]">{t.seriesPhotoModelHint}</p>
              </div>
            </div>
            <Badge
              variant="outline"
              className="border-[#d1fe17]/40 bg-[#d1fe17]/10 text-[11px] text-[#d1fe17]"
            >
              {selectedImage.name}
            </Badge>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {PIPELINE_MODELS.image.map((model) => (
              <SeriesModelCard
                key={model.id}
                model={model}
                selected={value.image_model === model.id}
                locale={locale}
                creditsUnit={t.seriesCreditsUnit}
                onSelect={() => onChange({ ...value, image_model: model.id })}
              />
            ))}
          </div>
        </div>

        <div className="h-px bg-white/[0.06]" />

        <div className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/[0.06] text-[#d1fe17]">
                <Film size={15} />
              </span>
              <div>
                <h3 className="text-sm font-medium text-white">{t.seriesVideoModel}</h3>
                <p className="text-xs text-[#828282]">{t.seriesVideoModelHint}</p>
              </div>
            </div>
            <Badge
              variant="outline"
              className="border-[#d1fe17]/40 bg-[#d1fe17]/10 text-[11px] text-[#d1fe17]"
            >
              {selectedVideo.name}
            </Badge>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {PIPELINE_MODELS.video.map((model) => (
              <SeriesModelCard
                key={model.id}
                model={model}
                selected={value.video_model === model.id}
                locale={locale}
                creditsUnit={t.seriesCreditsUnit}
                onSelect={() => onChange({ ...value, video_model: model.id })}
              />
            ))}
          </div>
        </div>

        <div className="h-px bg-white/[0.06]" />

        <div className="grid gap-3">
          <div>
            <h3 className="text-sm font-medium text-white">{t.seriesOptionsTitle}</h3>
            <p className="mt-0.5 text-xs text-[#828282]">{t.seriesOptionsLead}</p>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-[#101114] px-3.5 py-3 ring-1 ring-white/[0.08]">
              <div className="flex items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white/[0.05] text-[#d1fe17]">
                  <Captions size={16} />
                </span>
                <div>
                  <p className="text-sm font-medium text-white">{t.seriesSubtitles}</p>
                  <p className="mt-0.5 text-xs text-[#828282]">{t.seriesSubtitlesHint}</p>
                </div>
              </div>
              <Switch
                checked={value.subtitles}
                onCheckedChange={(subtitles) => onChange({ ...value, subtitles })}
                aria-label={t.seriesSubtitles}
              />
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-[#101114] px-3.5 py-3 ring-1 ring-white/[0.08]">
              <div className="flex items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white/[0.05] text-[#d1fe17]">
                  <Music size={16} />
                </span>
                <div>
                  <p className="text-sm font-medium text-white">{t.seriesMusic}</p>
                  <p className="mt-0.5 text-xs text-[#828282]">{t.seriesMusicHint}</p>
                </div>
              </div>
              <Switch
                checked={value.music}
                onCheckedChange={(music) => onChange({ ...value, music })}
                aria-label={t.seriesMusic}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="series-image-model">{t.seriesImageModel}</Label>
          <Select
            value={value.image_model}
            onValueChange={(image_model) => onChange({ ...value, image_model })}
          >
            <SelectTrigger
              id="series-image-model"
              aria-label={t.seriesImageModel}
              className="h-10 w-full rounded-xl bg-[#101114] ring-white/[0.08]"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="start" className="w-[var(--radix-select-trigger-width)]">
              <SelectGroup>
                {PIPELINE_MODELS.image.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    <span className="flex items-center gap-2">
                      <PipelineModelMark model={item} className="size-5 rounded-md" />
                      {item.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="series-video-model">{t.seriesVideoModel}</Label>
          <Select
            value={value.video_model}
            onValueChange={(video_model) => onChange({ ...value, video_model })}
          >
            <SelectTrigger
              id="series-video-model"
              aria-label={t.seriesVideoModel}
              className="h-10 w-full rounded-xl bg-[#101114] ring-white/[0.08]"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="start" className="w-[var(--radix-select-trigger-width)]">
              <SelectGroup>
                {PIPELINE_MODELS.video.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    <span className="flex items-center gap-2">
                      <PipelineModelMark model={item} className="size-5 rounded-md" />
                      {item.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[#101114] px-3 py-2.5 ring-1 ring-white/[0.06]">
          <div className="flex items-center gap-2.5">
            <Captions size={15} className="shrink-0 text-[#d1fe17]" />
            <div>
              <p className="text-xs font-medium text-white">{t.seriesSubtitles}</p>
              <p className="text-[11px] text-[#828282]">{t.seriesSubtitlesHint}</p>
            </div>
          </div>
          <Switch
            checked={value.subtitles}
            onCheckedChange={(subtitles) => onChange({ ...value, subtitles })}
            aria-label={t.seriesSubtitles}
          />
        </div>
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[#101114] px-3 py-2.5 ring-1 ring-white/[0.06]">
          <div className="flex items-center gap-2.5">
            <Music size={15} className="shrink-0 text-[#d1fe17]" />
            <div>
              <p className="text-xs font-medium text-white">{t.seriesMusic}</p>
              <p className="text-[11px] text-[#828282]">{t.seriesMusicHint}</p>
            </div>
          </div>
          <Switch
            checked={value.music}
            onCheckedChange={(music) => onChange({ ...value, music })}
            aria-label={t.seriesMusic}
          />
        </div>
      </div>
    </div>
  );
}
