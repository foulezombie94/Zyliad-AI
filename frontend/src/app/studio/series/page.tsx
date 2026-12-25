"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Library, Plus, Users, Clapperboard } from "lucide-react";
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

  function statusClass(status: Series["status"]) {
    if (status === "in_progress") {
      return "border-[#d1fe17]/25 bg-[#d1fe17]/10 text-[#d1fe17]";
    }
    if (status === "completed") {
      return "border-sky-300/20 bg-sky-300/10 text-sky-200";
    }
    return "border-white/10 bg-black/45 text-white/75 backdrop-blur-md";
  }

  return (
    <main className="min-h-full px-5 py-8 md:px-8 md:py-10 xl:px-10">
      <div className="mx-auto w-full max-w-[1560px]">
        <header className="flex flex-col gap-6 border-b border-white/[0.07] pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <div className="mb-3 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.24em] text-[#d1fe17]/75">
              <span className="h-px w-5 bg-[#d1fe17]/60" />
              {t.seriesTitle}
            </div>
            <h1 className="text-[clamp(2rem,3vw,2.65rem)] font-semibold leading-[1.05] tracking-[-0.055em] text-white">
              {t.seriesYours}
            </h1>
            <p className="mt-3 max-w-xl text-[13px] leading-6 text-white/45 md:text-sm">
              {t.seriesLead}
            </p>
          </div>
          <Button
            variant="brand"
            className="h-10 shrink-0 rounded-xl px-4 shadow-[0_0_28px_rgba(209,254,23,0.12)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_0_34px_rgba(209,254,23,0.2)]"
            onClick={() => setOpen(true)}
          >
            <Plus size={15} strokeWidth={2.2} />
            {t.seriesCreate}
          </Button>
        </header>

        <section className="pt-6" aria-label={t.seriesYours}>
          <div className="mb-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="grid size-7 place-items-center rounded-lg border border-white/[0.07] bg-white/[0.035] text-white/55">
                <Library size={14} />
              </span>
              <div>
                <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-white/90">
                  {t.seriesYours}
                </h2>
                <p className="mt-0.5 text-[11px] text-white/35">
                  {ready ? `${series.length} ${t.seriesCount}` : " "}
                </p>
              </div>
            </div>
            {ready && series.length > 0 ? (
              <span className="rounded-full border border-white/[0.07] bg-white/[0.025] px-2.5 py-1 font-mono text-[10px] text-white/45">
                {String(series.length).padStart(2, "0")}
              </span>
            ) : null}
          </div>

          {!ready ? (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 2xl:grid-cols-3">
              {Array.from({ length: 2 }).map((_, index) => (
                <Card key={index} className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#151719] p-0">
                  <Skeleton className="aspect-[16/8.5] rounded-none bg-white/[0.055]" />
                  <CardHeader className="gap-3 p-5">
                    <Skeleton className="h-5 w-36 bg-white/[0.06]" />
                    <Skeleton className="h-3 w-52 bg-white/[0.06]" />
                  </CardHeader>
                </Card>
              ))}
            </div>
          ) : series.length === 0 ? (
            <Card className="mt-2 overflow-hidden rounded-2xl border border-white/[0.07] bg-[radial-gradient(ellipse_at_top,rgba(209,254,23,0.055),transparent_58%),#151719] py-14 text-center shadow-none">
              <CardHeader className="items-center">
                <span className="mb-1 grid size-12 place-items-center rounded-2xl border border-[#d1fe17]/15 bg-[#d1fe17]/[0.07] text-[#d1fe17]">
                  <Library size={20} />
                </span>
                <CardTitle className="text-base text-white">{t.seriesEmpty}</CardTitle>
                <CardDescription className="max-w-sm text-white/45">{t.seriesEmptyHint}</CardDescription>
              </CardHeader>
              <CardFooter className="justify-center border-0 bg-transparent">
                <Button variant="brand" className="rounded-xl" onClick={() => setOpen(true)}>
                  <Plus size={15} />
                  {t.seriesCreate}
                </Button>
              </CardFooter>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 2xl:grid-cols-3">
              {series.map((item) => (
                <Link
                  key={item.id}
                  href={`/studio/series/${item.id}`}
                  aria-label={item.title}
                  className="group block min-w-0 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-[#d1fe17] focus-visible:ring-offset-4 focus-visible:ring-offset-[#0f1113]"
                >
                  <Card className="h-full overflow-hidden rounded-2xl border border-white/[0.075] bg-[#151719] p-0 shadow-[0_12px_40px_rgba(0,0,0,0.12)] transition-all duration-300 ease-out group-hover:-translate-y-1 group-hover:border-white/[0.16] group-hover:bg-[#191c1e] group-hover:shadow-[0_24px_60px_rgba(0,0,0,0.3)]">
                    <div className="relative aspect-[16/8.5] overflow-hidden bg-[#202326]">
                      <Image
                        src={THEME_IMAGES[(item.theme as ThemeId) || "realistic"] ?? "/themes/realistic.jpg"}
                        alt=""
                        fill
                        className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.045]"
                        quality={88}
                        sizes="(max-width: 1024px) 100vw, (max-width: 1536px) 50vw, 33vw"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/5 to-black/15 opacity-80 transition-opacity duration-300 group-hover:opacity-100" />
                      <div className="absolute inset-x-0 top-0 flex items-center justify-between p-3.5">
                        <span className="rounded-full border border-white/15 bg-black/35 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.16em] text-white/80 backdrop-blur-md">
                          {item.theme}
                        </span>
                        <Badge variant="outline" className={`rounded-full px-2.5 py-1 text-[10px] font-medium shadow-sm ${statusClass(item.status)}`}>
                          {statusLabel(item.status)}
                        </Badge>
                      </div>
                      <span className="absolute bottom-3.5 right-3.5 grid size-8 translate-y-1 place-items-center rounded-full border border-white/20 bg-black/35 text-white opacity-0 backdrop-blur-md transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
                        <ArrowUpRight size={15} />
                      </span>
                    </div>

                    <CardHeader className="gap-3 px-5 pb-4 pt-4">
                      <div className="flex min-w-0 items-center justify-between gap-3">
                        <CardTitle className="min-w-0 truncate text-[17px] font-semibold tracking-[-0.025em] text-white transition-colors group-hover:text-[#d1fe17]">
                          {item.title}
                        </CardTitle>
                        <span className="shrink-0 text-[10px] font-medium uppercase tracking-[0.12em] text-white/25 transition-colors group-hover:text-white/50">
                          {t.open}
                        </span>
                      </div>
                      <CardDescription className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-white/45">
                        <span className="inline-flex items-center gap-1.5">
                          <Users size={12} className="text-white/30" />
                          {item.character_count ?? 0} {t.seriesCharacters}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Clapperboard size={12} className="text-white/30" />
                          {item.episode_count ?? 0} {t.seriesEpisodes}
                        </span>
                      </CardDescription>
                    </CardHeader>
                    <CardFooter className="mx-5 border-t border-white/[0.055] bg-transparent px-0 py-3">
                      <span className="text-[10px] font-medium tracking-wide text-white/30 transition-colors group-hover:text-[#d1fe17]/70">
                        {t.seriesTitle}
                      </span>
                      <span className="ml-auto h-1 w-1 rounded-full bg-[#d1fe17]/45 transition-all duration-300 group-hover:w-5 group-hover:bg-[#d1fe17]" />
                    </CardFooter>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </section>

        {error ? (
          <p role="alert" className="mt-5 rounded-xl border border-[#fa0019]/15 bg-[#fa0019]/[0.05] px-3 py-2 text-xs text-[#ff7b86]">
            {error}
          </p>
        ) : null}
      </div>

      <SeriesCreateDialog
        open={open}
        onOpenChange={setOpen}
        onCreated={(created) => {
          setOpen(false);
          router.push(`/studio/series/${created.id}`);
        }}
      />
    </main>
  );
}
