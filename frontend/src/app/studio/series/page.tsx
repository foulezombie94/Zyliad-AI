"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Library, Plus } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { SeriesCreateDialog } from "@/components/SeriesCreateDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { THEME_IMAGES, type ThemeId } from "@/lib/themes";
import type { Series } from "@/lib/types";

export default function SeriesLibraryPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const [series, setSeries] = useState<Series[]>([]);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Series[]>("/v1/series")
      .then(setSeries)
      .catch((err: Error) => setError(err.message))
      .finally(() => setReady(true));
  }, []);

  function statusLabel(status: Series["status"]) {
    if (status === "in_progress") return t.seriesInProgress;
    if (status === "completed") return t.seriesCompleted;
    return t.seriesDraft;
  }

  return (
    <div className="px-4 py-6 md:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[#828282]">{t.seriesTitle}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-white">{t.seriesYours}</h1>
          <p className="mt-2 max-w-2xl text-sm text-[#828282]">{t.seriesLead}</p>
        </div>
        <Button variant="brand" className="h-10 rounded-xl px-4" onClick={() => setOpen(true)}>
          <Plus size={14} />
          {t.seriesCreate}
        </Button>
      </div>

      <div className="mt-6 flex items-center justify-between">
        <h2 className="text-sm font-medium text-white">{t.seriesYours}</h2>
        <p className="text-xs text-[#828282]">
          {series.length} {t.seriesCount}
        </p>
      </div>

      {!ready ? (
        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Card key={index} className="overflow-hidden rounded-2xl border-0 bg-[#141618] py-0 ring-white/[0.06]">
              <Skeleton className="aspect-[16/9] rounded-none bg-white/[0.06]" />
              <CardHeader>
                <Skeleton className="h-4 w-32 bg-white/[0.06]" />
                <Skeleton className="h-3 w-48 bg-white/[0.06]" />
              </CardHeader>
            </Card>
          ))}
        </div>
      ) : series.length === 0 ? (
        <Card className="mt-4 rounded-2xl border-0 bg-[#141618] py-10 text-center ring-white/[0.06]">
          <CardHeader className="items-center">
            <span className="grid size-10 place-items-center rounded-xl bg-white/[0.05] text-[#d1fe17]">
              <Library size={18} />
            </span>
            <CardTitle className="text-white">{t.seriesEmpty}</CardTitle>
            <CardDescription>{t.seriesEmptyHint}</CardDescription>
          </CardHeader>
          <CardFooter className="justify-center border-0 bg-transparent">
            <Button variant="brand" className="rounded-xl" onClick={() => setOpen(true)}>
              {t.seriesCreate}
            </Button>
          </CardFooter>
        </Card>
      ) : (
        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {series.map((item) => (
            <Link key={item.id} href={`/studio/series/${item.id}`}>
              <Card className="h-full overflow-hidden rounded-2xl border-0 bg-[#141618] py-0 ring-white/[0.06] transition-colors hover:ring-white/20">
                <div className="relative aspect-[16/9]">
                  <Image
                    src={THEME_IMAGES[(item.theme as ThemeId) || "realistic"] ?? "/themes/realistic.jpg"}
                    alt=""
                    fill
                    className="object-cover"
                    quality={85}
                    sizes="(max-width: 768px) 100vw, 33vw"
                  />
                </div>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="truncate text-white">{item.title}</CardTitle>
                    <Badge variant="outline" className="border-white/10 text-[#828282]">
                      {statusLabel(item.status)}
                    </Badge>
                  </div>
                  <CardDescription>
                    {item.theme} · {item.character_count ?? 0} {t.seriesCharacters} · {item.episode_count ?? 0}{" "}
                    {t.seriesEpisodes}
                  </CardDescription>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      )}

      {error && !open ? <p className="mt-4 text-sm text-[#fa0019]">{error}</p> : null}

      <SeriesCreateDialog
        open={open}
        onOpenChange={setOpen}
        onCreated={(created) => {
          setOpen(false);
          router.push(`/studio/series/${created.id}`);
        }}
      />
    </div>
  );
}
