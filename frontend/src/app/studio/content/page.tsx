"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/LanguageProvider";
import { StudioCanvas } from "@/components/StudioCanvas";
import { StudioCategoryFrame } from "@/components/StudioCategoryFrame";
import { ThemePicker } from "@/components/ThemePicker";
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
import { Textarea } from "@/components/ui/textarea";
import { readStoredTheme, storeTheme, type ThemeId } from "@/lib/themes";
import { cn } from "@/lib/utils";

const FORMATS = [
  { id: "vertical", ratio: "9:16", titleKey: "contentShorts", hintKey: "contentShortsHint", frame: "h-[420px] w-[236px]" },
  { id: "horizontal", ratio: "16:9", titleKey: "contentYoutube", hintKey: "contentYoutubeHint", frame: "h-[220px] w-[392px]" },
  { id: "square", ratio: "1:1", titleKey: "contentAds", hintKey: "contentAdsHint", frame: "size-[280px]" },
] as const;

export default function ContentPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const [formatId, setFormatId] = useState<(typeof FORMATS)[number]["id"]>("vertical");
  const [brief, setBrief] = useState("");
  const [theme, setTheme] = useState<ThemeId>("realistic");

  useEffect(() => {
    setTheme(readStoredTheme());
  }, []);
  const selected = FORMATS.find((item) => item.id === formatId) ?? FORMATS[0];

  function createContent() {
    const params = new URLSearchParams({ format: selected.id, theme });
    if (brief.trim()) params.set("prompt", brief.trim());
    router.push(`/studio/production?${params.toString()}`);
  }

  return (
    <StudioCategoryFrame
      title={t.contentHero}
      badges={[t.contentFormats, selected.ratio]}
      canvas={
        <StudioCanvas label={t.contentFormats} meta={t[selected.titleKey]}>
          <div className="flex w-[980px] items-end justify-center gap-6">
            {FORMATS.map((item) => (
              <button
                key={item.id}
                type="button"
                data-canvas-ui
                onClick={() => setFormatId(item.id)}
                className="flex flex-col items-center gap-2"
              >
                <span className="text-[11px] text-[#828282]">
                  {t[item.titleKey]} · {item.ratio}
                </span>
                <span
                  className={cn(
                    "grid place-items-center rounded-md bg-[#17181b] px-4 text-center shadow-[0_18px_50px_rgba(0,0,0,0.35)] ring-1 ring-white/[0.08]",
                    item.frame,
                    formatId === item.id && "ring-2 ring-[#d1fe17]",
                  )}
                >
                  <span>
                    <span className="block text-sm text-white">{t[item.titleKey]}</span>
                    <span className="mt-2 block text-xs leading-5 text-[#9a9a9a]">
                      {brief.trim() || t[item.hintKey]}
                    </span>
                  </span>
                </span>
              </button>
            ))}
          </div>
        </StudioCanvas>
      }
      inspector={
        <Card className="rounded-2xl bg-[#141618] ring-white/[0.08]">
          <CardHeader>
            <CardTitle className="text-white">{t.contentSettings}</CardTitle>
            <CardDescription>{t.contentLead}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label>{t.contentFormat}</Label>
              <div className="grid gap-2">
                {FORMATS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFormatId(item.id)}
                    className={cn(
                      "rounded-xl px-3 py-3 text-left ring-1 ring-white/[0.06]",
                      formatId === item.id ? "bg-[#1c1e21] ring-[#d1fe17]" : "bg-[#101114]",
                    )}
                  >
                    <p className="text-sm text-white">
                      {t[item.titleKey]} · {item.ratio}
                    </p>
                    <p className="mt-1 text-xs text-[#828282]">{t[item.hintKey]}</p>
                  </button>
                ))}
              </div>
            </div>
            <ThemePicker
              value={theme}
              onChange={(id) => {
                setTheme(id);
                storeTheme(id);
              }}
            />
            <div className="flex flex-col gap-2">
              <Label htmlFor="content-brief">{t.prompt}</Label>
              <Textarea
                id="content-brief"
                className="min-h-28 resize-none"
                placeholder={t.promptPlaceholder}
                value={brief}
                onChange={(event) => setBrief(event.target.value)}
              />
            </div>
          </CardContent>
          <CardFooter className="border-white/[0.06] bg-transparent">
            <Button variant="brand" className="h-11 w-full rounded-xl" onClick={createContent}>
              {t.createContent}
            </Button>
          </CardFooter>
        </Card>
      }
    />
  );
}
