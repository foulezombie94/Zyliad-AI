"use client";

import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { PipelineModelMark } from "@/components/PipelineModelMark";
import { useLanguage } from "@/components/LanguageProvider";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  PIPELINE_MODELS,
  PIPELINE_STEPS,
  pipelineCost,
  pipelineModel,
  type PipelineSelection,
  type PipelineStepId,
  type PipelineStrategy,
} from "@/lib/pipeline-models";
import { cn } from "@/lib/utils";

export function AskPipelineSelector({
  pipeline,
  strategy,
  credits,
  onStrategy,
  onChange,
}: {
  pipeline: PipelineSelection;
  strategy: PipelineStrategy;
  credits: number | null;
  onStrategy: (strategy: PipelineStrategy) => void;
  onChange: (step: PipelineStepId, id: string) => void;
}) {
  const { locale, t } = useLanguage();
  const [openStep, setOpenStep] = useState<PipelineStepId | null>(null);
  const auto = strategy !== "manual";
  const cost = pipelineCost(pipeline);
  const video = pipelineModel("video", pipeline.video);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t.askPipeline}
          className="inline-flex h-8 min-w-0 max-w-[136px] shrink items-center gap-1.5 rounded-full bg-white/[0.045] px-1.5 pr-2 text-white ring-1 ring-white/[0.08] transition-colors hover:bg-white/[0.08] sm:max-w-[210px] sm:gap-2 sm:px-2 sm:pr-2.5"
        >
          <PipelineModelMark model={video} className="size-5 shrink-0" />
          <span className="truncate text-[12px] font-medium">
            {auto ? t.askAuto : t.askManual}
          </span>
          <ChevronDown size={13} className="shrink-0 text-[#8d8d8d]" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        sideOffset={8}
        collisionPadding={12}
        className="max-h-[min(76vh,520px)] w-[min(286px,calc(100vw-1.5rem))] gap-0 overflow-y-auto overscroll-contain rounded-2xl border-0 bg-[#141619]/98 p-2.5 text-[#d4d4d4] shadow-[0_20px_50px_rgba(0,0,0,0.65)] ring-1 ring-white/[0.12] backdrop-blur-xl supports-[height:100dvh]:max-h-[min(76dvh,520px)] sm:max-h-[min(78dvh,560px)] sm:w-[360px] sm:p-3"
      >
        <div className="mb-2 flex items-center justify-between gap-2 sm:mb-3 sm:items-start sm:gap-3">
          <p className="text-xs font-semibold text-white sm:text-sm sm:font-medium">{t.askPipeline}</p>
          <p className="shrink-0 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium tabular-nums text-[#a8abb0] sm:bg-transparent sm:p-0 sm:text-[11px] sm:font-normal sm:text-[#828282]">
            {credits == null ? t.askCreditsUnknown : `${credits} cr`}
            {" · "}
            ~{cost} cr
          </p>
        </div>

        <div className="mb-1.5 grid grid-cols-2 gap-1 rounded-xl bg-[#0d0f12] p-0.5 ring-1 ring-white/[0.05] sm:mb-3 sm:bg-[#101114] sm:p-1 sm:ring-0">
          <button
            type="button"
            onClick={() => onStrategy(strategy === "auto-economy" ? "auto-economy" : "auto-best")}
            className={cn(
              "rounded-lg px-2 py-1 text-[11px] font-medium transition-colors sm:py-1.5 sm:text-xs",
              auto ? "bg-white/[0.1] text-white" : "text-[#8e9094] hover:text-white",
            )}
          >
            {t.askAuto}
          </button>
          <button
            type="button"
            onClick={() => onStrategy("manual")}
            className={cn(
              "rounded-lg px-2 py-1 text-[11px] font-medium transition-colors sm:py-1.5 sm:text-xs",
              !auto ? "bg-white/[0.1] text-white" : "text-[#8e9094] hover:text-white",
            )}
          >
            {t.askManual}
          </button>
        </div>

        {auto ? (
          <div className="mb-2 grid grid-cols-2 gap-1.5 sm:mb-3 sm:gap-2">
            <button
              type="button"
              onClick={() => onStrategy("auto-best")}
              className={cn(
                "rounded-xl px-2.5 py-1.5 text-center transition-colors ring-1 sm:px-3 sm:py-2 sm:text-left",
                strategy === "auto-best"
                  ? "bg-[#d1fe17]/10 text-[#d1fe17] ring-[#d1fe17]/50 sm:bg-white/[0.05] sm:text-white"
                  : "bg-[#0d0f12] text-[#a0a2a6] ring-white/[0.06] sm:bg-transparent",
              )}
            >
              <p className="text-[11px] font-medium sm:text-xs sm:text-white">{t.askAutoBest}</p>
              <p className="mt-1 hidden text-[11px] leading-4 text-[#828282] sm:block">{t.askAutoBestHint}</p>
            </button>
            <button
              type="button"
              onClick={() => onStrategy("auto-economy")}
              className={cn(
                "rounded-xl px-2.5 py-1.5 text-center transition-colors ring-1 sm:px-3 sm:py-2 sm:text-left",
                strategy === "auto-economy"
                  ? "bg-[#d1fe17]/10 text-[#d1fe17] ring-[#d1fe17]/50 sm:bg-white/[0.05] sm:text-white"
                  : "bg-[#0d0f12] text-[#a0a2a6] ring-white/[0.06] sm:bg-transparent",
              )}
            >
              <p className="text-[11px] font-medium sm:text-xs sm:text-white">{t.askAutoEconomy}</p>
              <p className="mt-1 hidden text-[11px] leading-4 text-[#828282] sm:block">{t.askAutoEconomyHint}</p>
            </button>
          </div>
        ) : null}

        <div className="divide-y divide-white/[0.06] overflow-hidden rounded-xl bg-[#0d0f12] ring-1 ring-white/[0.07] sm:flex sm:flex-col sm:gap-1.5 sm:divide-y-0 sm:overflow-visible sm:rounded-none sm:bg-transparent sm:ring-0">
          {PIPELINE_STEPS.map((step) => {
            const selected = pipelineModel(step.id, pipeline[step.id]);
            const open = openStep === step.id;
            const shortTitle =
              step.id === "llm"
                ? "LLM"
                : step.id === "image"
                  ? "Image"
                  : step.id === "video"
                    ? locale === "en"
                      ? "Video"
                      : "Vidéo"
                    : step.id === "audio"
                      ? "Audio"
                      : locale === "en"
                        ? "Subs"
                        : "Sous-titres";
            return (
              <div
                key={step.id}
                className="sm:rounded-xl sm:bg-[#101114] sm:ring-1 sm:ring-white/[0.06]"
              >
                <button
                  type="button"
                  onClick={() => setOpenStep(open ? null : step.id)}
                  className={cn(
                    "flex w-full items-center gap-2 px-2.5 py-2 text-left transition-colors hover:bg-white/[0.03] sm:gap-2.5 sm:py-2",
                    open && "bg-white/[0.04] sm:bg-transparent",
                  )}
                >
                  <span className="grid size-5 shrink-0 place-items-center rounded-md bg-white/[0.06] text-[10px] font-medium tabular-nums text-[#8e9094] sm:size-6">
                    {step.index}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2 sm:block">
                      <span className="truncate text-[11px] text-[#828282] sm:hidden">
                        {shortTitle}
                      </span>
                      <span className="hidden truncate text-[11px] text-[#828282] sm:block">
                        {locale === "en" ? step.titleEn : step.titleFr}
                      </span>
                      <span className="truncate text-[11px] font-medium text-white sm:text-sm sm:font-normal">
                        {selected.name}
                      </span>
                    </span>
                  </span>
                  <PipelineModelMark model={selected} className="size-6 shrink-0 sm:size-7" />
                </button>
                {open ? (
                  <div className="border-t border-white/[0.06] bg-[#121418] px-1.5 py-1 sm:bg-transparent sm:py-1.5">
                    {PIPELINE_MODELS[step.id].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        disabled={auto}
                        onClick={() => onChange(step.id, item.id)}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-left sm:px-2",
                          auto ? "opacity-70" : "hover:bg-white/[0.05]",
                        )}
                      >
                        <PipelineModelMark model={item} className="size-5 shrink-0 sm:size-7" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[11px] font-medium text-white sm:text-xs sm:font-normal">
                            {item.name}
                          </span>
                          <span className="block text-[10px] text-[#828282]">
                            {item.cost} {t.creditsTitle}
                          </span>
                        </span>
                        {pipeline[step.id] === item.id ? (
                          <Check size={12} className="shrink-0 text-[#d1fe17] sm:size-[13px]" />
                        ) : null}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
