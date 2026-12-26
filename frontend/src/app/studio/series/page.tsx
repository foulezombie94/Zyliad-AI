"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { LayoutGrid, List, Plus, Search, Users, Clapperboard } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { SeriesCreateDialog } from "@/components/SeriesCreateDialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { apiWhenReady } from "@/lib/apiWhenReady";
import type { Messages } from "@/lib/i18n";
import {
  SERIES_VIDEO_THEMES,
  THEME_IMAGES,
  themeById,
  type ThemeId,
} from "@/lib/themes";
import type { Series } from "@/lib/types";

type StatusFilter = "all" | Series["status"];
type SortKey = "recent" | "title";
type ViewMode = "grid" | "list";

const RECOMMENDED_THEMES: ThemeId[] = ["fruit", "realistic", "explainer", "clay"];

function seriesCover(item: Series) {
  if (item.theme === "custom") return "/themes/realistic.jpg";
  return THEME_IMAGES[item.theme as ThemeId] ?? "/themes/realistic.jpg";
}

function seriesThemeLabel(item: Series, customLabel: string) {
  if (item.theme === "custom") return item.custom_style?.trim() || customLabel;
  return themeById(item.theme).name;
}

function seriesFormatLabel(format: Series["format"], t: Messages) {
  if (format === "horizontal") return t.seriesFormatHorizontal;
  if (format === "square") return t.seriesFormatSquare;
  return t.seriesFormatVertical;
}

function statusLabel(status: Series["status"], t: Messages) {
  if (status === "in_progress") return t.seriesInProgress;
  if (status === "completed") return t.seriesCompleted;
  return t.seriesDraft;
}

function relativeUpdated(iso: string, locale: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return locale === "en" ? "just now" : "à l’instant";
  if (minutes < 60) return locale === "en" ? `${minutes} min ago` : `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return locale === "en" ? `${hours} h ago` : `il y a ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 14) return locale === "en" ? `${days} d ago` : `il y a ${days} j`;
  return date.toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function matchesQuery(item: Series, query: string) {
  if (!query) return true;
  const haystack = `${item.title} ${item.logline ?? ""}`.toLowerCase();
  return haystack.includes(query);
}

export default function SeriesLibraryPage() {
  const router = useRouter();
  const { locale, t } = useLanguage();
  const [series, setSeries] = useState<Series[]>([]);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [createTheme, setCreateTheme] = useState<ThemeId | undefined>();
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("recent");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  useEffect(() => {
    let cancelled = false;
    apiWhenReady<Series[]>("/v1/series")
      .then((list) => {
        if (cancelled) return;
        setSeries(list);
        setLoadError(false);
      })
      .catch(() => {
        if (cancelled) return;
        setSeries([]);
        setLoadError(true);
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  function retryLoad() {
    setReady(false);
    setLoadError(false);
    setReloadKey((value) => value + 1);
  }

  function openCreate(theme?: ThemeId) {
    setCreateTheme(theme);
    setOpen(true);
  }

  const normalizedQuery = query.trim().toLowerCase();

  const statusCounts = useMemo(() => {
    return {
      all: series.length,
      draft: series.filter((item) => item.status === "draft").length,
      in_progress: series.filter((item) => item.status === "in_progress").length,
      completed: series.filter((item) => item.status === "completed").length,
    };
  }, [series]);

  const visibleSeries = useMemo(() => {
    const filtered = series.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      return matchesQuery(item, normalizedQuery);
    });

    return [...filtered].sort((a, b) => {
      if (sortKey === "title") {
        return a.title.localeCompare(b.title, locale === "en" ? "en" : "fr", {
          sensitivity: "base",
        });
      }
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });
  }, [series, statusFilter, normalizedQuery, sortKey, locale]);

  const recommended = RECOMMENDED_THEMES.map((id) =>
    SERIES_VIDEO_THEMES.find((theme) => theme.id === id),
  ).filter((theme): theme is (typeof SERIES_VIDEO_THEMES)[number] => Boolean(theme));

  const filters: Array<{ id: StatusFilter; label: string; count: number }> = [
    { id: "all", label: t.seriesFilterAll, count: statusCounts.all },
    { id: "draft", label: t.seriesDraft, count: statusCounts.draft },
    { id: "in_progress", label: t.seriesInProgress, count: statusCounts.in_progress },
    { id: "completed", label: t.seriesCompleted, count: statusCounts.completed },
  ];

  return (
    <div className="zy-series-shell">
      <div className="zy-series-page">
        <header className="zy-series-masthead">
          <div className="zy-series-masthead-copy">
            <h1 id="series-library-title">{t.seriesYours}</h1>
            <p>{t.seriesLead}</p>
          </div>
        </header>

        {ready && !loadError ? (
          <div className="zy-series-toolbar">
            <fieldset className="zy-series-filters">
              <legend className="sr-only">{t.seriesFilterLabel}</legend>
              {filters.map((filter) => (
                <label key={filter.id} className="zy-series-filter">
                  <input
                    type="radio"
                    name="series-status"
                    value={filter.id}
                    checked={statusFilter === filter.id}
                    onChange={() => setStatusFilter(filter.id)}
                  />
                  <span>
                    {filter.label}
                    <span className="zy-series-filter-count"> ({filter.count})</span>
                  </span>
                </label>
              ))}
            </fieldset>

            <div className="zy-series-toolbar-tools">
              <search className="zy-series-search">
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                  }}
                >
                  <label htmlFor="series-search" className="sr-only">
                    {t.seriesSearchLabel}
                  </label>
                  <Search size={15} aria-hidden="true" />
                  <input
                    id="series-search"
                    type="search"
                    name="q"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={t.seriesSearchPlaceholder}
                    autoComplete="off"
                  />
                </form>
              </search>

              <label className="zy-series-sort">
                <span>{t.seriesSortLabel}</span>
                <select
                  value={sortKey}
                  onChange={(event) => setSortKey(event.target.value as SortKey)}
                >
                  <option value="recent">{t.seriesSortRecent}</option>
                  <option value="title">{t.seriesSortTitle}</option>
                </select>
              </label>

              <div className="zy-series-view" role="group" aria-label={t.seriesViewLabel}>
                <button
                  type="button"
                  aria-pressed={viewMode === "grid"}
                  aria-label={t.seriesViewGrid}
                  title={t.seriesViewGrid}
                  onClick={() => setViewMode("grid")}
                >
                  <LayoutGrid size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === "list"}
                  aria-label={t.seriesViewList}
                  title={t.seriesViewList}
                  onClick={() => setViewMode("list")}
                >
                  <List size={16} aria-hidden="true" />
                </button>
              </div>

              <Button
                variant="brand"
                className="zy-series-create h-10 rounded-xl px-4"
                onClick={() => openCreate()}
                aria-haspopup="dialog"
                aria-expanded={open}
              >
                <Plus size={14} />
                {t.seriesCreate}
              </Button>
            </div>
          </div>
        ) : null}

        {!ready ? (
          <div className="zy-series-grid" data-view="grid" aria-busy="true" aria-live="polite">
            <p className="sr-only">{t.seriesLoading}</p>
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="zy-series-card zy-series-card-skeleton">
                <Skeleton className="zy-series-card-media rounded-none bg-[#1c1c19]/[0.06]" />
                <div className="zy-series-card-body">
                  <Skeleton className="h-4 w-32 bg-[#1c1c19]/[0.06]" />
                  <Skeleton className="h-3 w-48 bg-[#1c1c19]/[0.06]" />
                </div>
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div className="zy-series-empty" role="alert">
            <p>{t.seriesLoadError}</p>
            <Button variant="outline" className="h-10 rounded-xl" onClick={retryLoad}>
              {t.seriesRetry}
            </Button>
          </div>
        ) : (
          <>
            {series.length === 0 ? (
              <p className="zy-series-empty-lead">{t.seriesEmptyHint}</p>
            ) : null}

            {visibleSeries.length === 0 && series.length > 0 ? (
              <div className="zy-series-empty" role="status">
                <h2>{t.seriesNoResults}</h2>
                <p>{t.seriesNoResultsHint}</p>
              </div>
            ) : null}

            <ul className="zy-series-grid" data-view={viewMode} id="series-library-grid">
              {visibleSeries.map((item, index) => {
                const themeLabel = seriesThemeLabel(item, t.seriesCustom);
                const updatedLabel = relativeUpdated(item.updated_at, locale);
                const href = `/studio/series/${item.id}`;

                return (
                  <li key={item.id}>
                    <article className="zy-series-card" data-status={item.status}>
                      <div className="zy-series-card-media" data-format={item.format}>
                        <Image
                          src={seriesCover(item)}
                          alt=""
                          fill
                          className="object-cover"
                          quality={85}
                          preload={index === 0}
                          fetchPriority={index === 0 ? "high" : "auto"}
                          sizes={
                            viewMode === "list"
                              ? "(max-width: 719px) 100vw, 220px"
                              : "(max-width: 719px) 100vw, (max-width: 1099px) 50vw, 33vw"
                          }
                        />
                        <span className="zy-series-badge">{statusLabel(item.status, t)}</span>
                      </div>
                      <div className="zy-series-card-body">
                        <h2>
                          <Link href={href} className="zy-series-card-link">
                            {item.title}
                          </Link>
                        </h2>
                        <p className="zy-series-tags">
                          <span>{themeLabel}</span>
                          <span>{seriesFormatLabel(item.format, t)}</span>
                        </p>
                        <p className="zy-series-meta">
                          <span>
                            <Users size={13} aria-hidden="true" />
                            {item.character_count ?? 0} {t.seriesCharacters}
                          </span>
                          <span>
                            <Clapperboard size={13} aria-hidden="true" />
                            {item.episode_count ?? 0} {t.seriesEpisodes}
                          </span>
                        </p>
                        <footer className="zy-series-card-footer">
                          {updatedLabel ? (
                            <p className="zy-series-updated">
                              {t.seriesUpdated} {updatedLabel}
                            </p>
                          ) : (
                            <span />
                          )}
                          <Link href={href} className="zy-series-edit">
                            {t.seriesEdit}
                            <span className="sr-only"> {item.title}</span>
                          </Link>
                        </footer>
                      </div>
                    </article>
                  </li>
                );
              })}
              <li>
                <button
                  type="button"
                  className="zy-series-create-card"
                  onClick={() => openCreate()}
                  aria-haspopup="dialog"
                  aria-expanded={open}
                >
                  <Plus size={18} aria-hidden="true" />
                  <strong>{t.seriesCreateCard}</strong>
                  <span>{t.seriesCreateCardHint}</span>
                </button>
              </li>
            </ul>

            <section className="zy-series-models" aria-labelledby="series-models-title">
              <div className="zy-series-models-copy">
                <h2 id="series-models-title">{t.seriesModelsTitle}</h2>
                <p>{t.seriesRecommendedLead}</p>
              </div>
              <ul className="zy-series-models-grid">
                {recommended.map((theme) => (
                  <li key={theme.id}>
                    <button
                      type="button"
                      className="zy-series-model"
                      onClick={() => openCreate(theme.id)}
                      aria-haspopup="dialog"
                    >
                      <span className="zy-series-model-media">
                        <Image
                          src={THEME_IMAGES[theme.id]}
                          alt=""
                          fill
                          className="object-cover"
                          sizes="(max-width: 719px) 100vw, 25vw"
                        />
                      </span>
                      <span className="zy-series-model-copy">
                        <strong>{theme.name}</strong>
                        <span>{locale === "en" ? theme.hintEn : theme.hintFr}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}

        <SeriesCreateDialog
          open={open}
          initialTheme={createTheme}
          onOpenChange={(next) => {
            setOpen(next);
            if (!next) setCreateTheme(undefined);
          }}
          onCreated={(created) => {
            setOpen(false);
            setCreateTheme(undefined);
            router.push(`/studio/series/${created.id}`);
          }}
        />
      </div>
    </div>
  );
}
