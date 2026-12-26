"use client";

import Image from "next/image";
import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  Check,
  ImagePlus,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { CharacterCreateDialog, type CharacterDraft } from "@/components/CharacterCreateDialog";
import { CharacterPortrait } from "@/components/CharacterPortrait";
import { PipelineModelMark } from "@/components/PipelineModelMark";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { apiWhenReady } from "@/lib/apiWhenReady";
import { pipelineModel } from "@/lib/pipeline-models";
import { THEME_IMAGES, themeById, type ThemeId } from "@/lib/themes";
import type { Character } from "@/lib/types";
import { cn } from "@/lib/utils";

function CastingHeaderEmblem() {
  return (
    <span className="relative grid size-16 place-items-center rounded-2xl bg-[linear-gradient(160deg,#1d2126_0%,#111316_100%)] shadow-[0_12px_30px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.1)] ring-1 ring-[#1c1c19]/[0.1]">
      <svg viewBox="0 0 40 40" fill="none" className="size-9" aria-hidden="true">
        {/* Left faded card */}
        <rect
          x="5"
          y="10"
          width="14"
          height="20"
          rx="3"
          transform="rotate(-8 5 10)"
          fill="#171a1f"
          stroke="rgba(255,255,255,0.18)"
          strokeWidth="1.4"
        />
        {/* Right faded card */}
        <rect
          x="21"
          y="8"
          width="14"
          height="20"
          rx="3"
          transform="rotate(8 21 8)"
          fill="#171a1f"
          stroke="rgba(255,255,255,0.18)"
          strokeWidth="1.4"
        />
        {/* Center hero card */}
        <rect
          x="12"
          y="7"
          width="16"
          height="24"
          rx="3.5"
          fill="#101215"
          stroke="#d1fe17"
          strokeWidth="1.6"
        />
        <circle cx="20" cy="15.2" r="3.2" fill="#d1fe17" />
        <path
          d="M14.8 25.5C15.2 21.8 17.3 20.1 20 20.1C22.7 20.1 24.8 21.8 25.2 25.5"
          fill="#d1fe17"
          fillOpacity="0.9"
        />
      </svg>
    </span>
  );
}

export default function CharactersPage() {
  const { locale, t } = useLanguage();
  const fr = locale !== "en";

  const [characters, setCharacters] = useState<Character[]>([]);
  const [initializing, setInitializing] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [themeFilter, setThemeFilter] = useState<string>("all");

  const [open, setOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"full" | "simple">("full");
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [isDesktopInspector, setIsDesktopInspector] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1280px)");
    const update = () => {
      setIsDesktopInspector(mq.matches);
      if (mq.matches) setMobileSheetOpen(false);
    };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const [name, setName] = useState("");
  const [appearance, setAppearance] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function refresh() {
    try {
      const items = await apiWhenReady<Character[]>("/v1/characters");
      setCharacters(items);
      setSelectedId((current) => current ?? items[0]?.id ?? null);
    } finally {
      setInitializing(false);
    }
  }

  useEffect(() => {
    refresh().catch((err: Error) => {
      setError(err.message);
      setInitializing(false);
    });
  }, []);

  const selected =
    characters.find((character) => character.id === selectedId) ?? characters[0];

  useEffect(() => {
    if (!selected) return;
    setName(selected.name);
    setAppearance(selected.appearance.description ?? "");
    setSavedNotice(false);
    setConfirmDelete(false);
  }, [selected]);

  const availableThemes = useMemo(() => {
    const ids = new Set<string>();
    characters.forEach((c) => {
      if (c.appearance.theme) ids.add(c.appearance.theme);
    });
    return Array.from(ids);
  }, [characters]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return characters.filter((c) => {
      if (themeFilter !== "all" && c.appearance.theme !== themeFilter) return false;
      if (!q) return true;
      const desc = (c.appearance.description ?? c.identity.personality ?? "").toLowerCase();
      return c.name.toLowerCase().includes(q) || desc.includes(q);
    });
  }, [characters, search, themeFilter]);

  function openDialog(mode: "full" | "simple") {
    setDialogMode(mode);
    setOpen(true);
  }

  async function createCharacter(draft: CharacterDraft) {
    const created = await api<Character>("/v1/characters", {
      method: "POST",
      body: JSON.stringify(draft),
    });
    setCharacters((current) => [created, ...current]);
    setSelectedId(created.id);
    setThemeFilter("all");
    setSearch("");
    window.setTimeout(() => {
      void refresh();
    }, 2500);
  }

  async function saveSheet(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    setSavedNotice(false);
    setError(null);
    try {
      const updated = await api<Character>(`/v1/characters/${selected.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: name.trim(),
          appearance: appearance.trim(),
        }),
      });
      setCharacters((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2400);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setSaving(false);
    }
  }

  async function regenerate() {
    if (!selected) return;
    setRegenerating(true);
    setError(null);
    try {
      const updated = await api<Character>(`/v1/characters/${selected.id}/portrait`, {
        method: "POST",
        body: JSON.stringify({
          name: selected.name,
          appearance: selected.appearance.description,
          theme: selected.appearance.theme,
          source:
            selected.appearance.source === "photo" ||
            selected.appearance.source === "upload"
              ? "description"
              : selected.appearance.source,
        }),
      });
      setCharacters((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      window.setTimeout(() => {
        void refresh();
      }, 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setRegenerating(false);
    }
  }

  async function removeCharacter() {
    if (!selected) return;
    setDeleting(true);
    setError(null);
    try {
      await api(`/v1/characters/${selected.id}`, { method: "DELETE" });
      const next = characters.filter((item) => item.id !== selected.id);
      setCharacters(next);
      setSelectedId(next[0]?.id ?? null);
      setConfirmDelete(false);
      setMobileSheetOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setDeleting(false);
    }
  }

  const isSelectedUpload =
    selected?.appearance.source === "upload" ||
    selected?.appearance.source === "photo";
  const isDirty =
    Boolean(selected) &&
    (name.trim() !== selected!.name ||
      appearance.trim() !== (selected!.appearance.description ?? "").trim());

  function selectCharacter(id: string) {
    setSelectedId(id);
    if (!isDesktopInspector) {
      setMobileSheetOpen(true);
    }
  }

  const inspectorBody = selected ? (
    <>
      <div className="relative aspect-[16/10] max-h-[240px] w-full overflow-hidden bg-[#f3f4ef] xl:aspect-[4/3] xl:max-h-[270px]">
        <CharacterPortrait
          assetId={selected.reference_asset_id}
          name={selected.name}
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#141618] via-[#141618]/55 to-transparent" />
        <div className="absolute inset-x-4 bottom-2.5 flex items-end justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold text-white">
              {selected.name}
            </p>
            <p className="text-xs text-[#a8abb0]">
              {t.charactersLockedSheet}
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={saveSheet} className="space-y-3.5 p-4">
        <div className="grid grid-cols-2 gap-2">
          <div className="flex min-w-0 items-center gap-2 rounded-xl bg-[#ffffff] px-2.5 py-2 ring-1 ring-[#1c1c19]/[0.06]">
            <div className="relative size-6 shrink-0 overflow-hidden rounded-md">
              <Image
                src={
                  THEME_IMAGES[
                    (selected.appearance.theme as ThemeId) || "realistic"
                  ] ?? "/themes/realistic.jpg"
                }
                alt=""
                fill
                className="object-cover"
                quality={75}
                sizes="48px"
              />
            </div>
            <span className="truncate text-xs text-[#1c1c19]">
              {themeById(selected.appearance.theme).name}
            </span>
          </div>

          <div className="flex min-w-0 items-center gap-2 rounded-xl bg-[#ffffff] px-2.5 py-2 ring-1 ring-[#1c1c19]/[0.06]">
            {isSelectedUpload ? (
              <>
                <span className="grid size-6 shrink-0 place-items-center rounded-md bg-[#1c1c19]/[0.08] text-[#55750a]">
                  <ImagePlus size={13} />
                </span>
                <span className="truncate text-xs text-[#1c1c19]">
                  {fr ? "Photo importée" : "Uploaded photo"}
                </span>
              </>
            ) : (
              <>
                <PipelineModelMark
                  model={pipelineModel(
                    "image",
                    selected.appearance.image_model ?? "nano-banana",
                  )}
                  className="size-6 shrink-0 rounded-md"
                />
                <span className="truncate text-xs text-[#1c1c19]">
                  {
                    pipelineModel(
                      "image",
                      selected.appearance.image_model ?? "nano-banana",
                    ).name
                  }
                </span>
              </>
            )}
          </div>
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="sheet-name" className="text-xs text-[#6b6c66]">
            {t.characterName}
          </Label>
          <Input
            id="sheet-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            minLength={2}
            className="h-9 rounded-xl border-[#1c1c19]/[0.08] bg-[#ffffff] text-[16px] text-[#1c1c19] sm:text-sm"
          />
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="sheet-look" className="text-xs text-[#6b6c66]">
            {t.charactersDescription}
          </Label>
          <Textarea
            id="sheet-look"
            value={appearance}
            onChange={(event) => setAppearance(event.target.value)}
            required
            minLength={2}
            className="min-h-24 rounded-xl border-[#1c1c19]/[0.08] bg-[#ffffff] text-[16px] text-[#1c1c19] sm:text-sm"
          />
        </div>

        <div className="space-y-2 pt-1">
          <Button
            type="submit"
            variant="brand"
            className="h-10 w-full rounded-xl"
            disabled={saving || (!isDirty && !savedNotice)}
          >
            {saving ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                {fr ? "Enregistrement..." : "Saving..."}
              </>
            ) : savedNotice ? (
              <>
                <Check size={14} />
                {fr ? "Enregistré" : "Saved"}
              </>
            ) : (
              t.saveCharacter
            )}
          </Button>

          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="secondary"
              className="h-9 rounded-xl bg-[#1c1c19]/[0.06] px-2.5 text-xs text-[#1c1c19] ring-1 ring-[#1c1c19]/[0.07] hover:bg-[#1c1c19]/[0.1]"
              disabled={regenerating || deleting}
              onClick={() => void regenerate()}
            >
              {regenerating ? (
                <Loader2 size={13} className="shrink-0 animate-spin" />
              ) : (
                <RefreshCw size={13} className="shrink-0" />
              )}
              <span className="truncate sm:hidden">{fr ? "Régénérer" : "Regenerate"}</span>
              <span className="hidden truncate sm:inline">{t.charactersRegenerate}</span>
            </Button>

            {confirmDelete ? (
              <Button
                type="button"
                variant="destructive"
                className="h-9 rounded-xl text-xs"
                disabled={deleting}
                onClick={() => void removeCharacter()}
              >
                {deleting ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Trash2 size={13} />
                )}
                {fr ? "Confirmer" : "Confirm"}
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                className="h-9 rounded-xl bg-[#1c1c19]/[0.04] text-xs text-[#3f403b] ring-1 ring-[#1c1c19]/[0.06] hover:bg-rose-500/15 hover:text-rose-300 hover:ring-rose-500/30"
                disabled={deleting}
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 size={13} />
                {t.charactersDelete}
              </Button>
            )}
          </div>
        </div>
      </form>
    </>
  ) : null;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-5 sm:py-6 md:px-6">
      {/* HEADER */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#1c1c19] sm:text-[26px]">
              {t.charactersHero}
            </h1>
            {!initializing ? (
              <Badge
                variant="outline"
                className="rounded-full border-[#1c1c19]/10 bg-[#1c1c19]/[0.04] px-2.5 py-0.5 text-xs font-medium tabular-nums text-[#6b6c66]"
              >
                {characters.length}
              </Badge>
            ) : null}
          </div>
          <p className="mt-1 max-w-2xl text-sm text-[#6b6c66]">
            {fr
              ? "Créez ou importez votre casting pour garder une identité constante sur chaque scène."
              : "Create or import your cast to keep a consistent identity across every scene."}
          </p>
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:shrink-0 sm:items-center">
          <Button
            variant="secondary"
            className="h-10 w-full justify-center whitespace-nowrap rounded-xl bg-[#1c1c19]/[0.06] px-3 text-xs font-medium text-[#1c1c19] ring-1 ring-[#1c1c19]/[0.08] hover:bg-[#1c1c19]/[0.1] sm:h-9 sm:w-auto sm:px-3.5 sm:text-sm"
            onClick={() => openDialog("simple")}
          >
            <ImagePlus size={15} className="shrink-0" />
            <span className="truncate">{fr ? "Ajouter sans IA" : "Add without AI"}</span>
          </Button>
          <Button
            variant="brand"
            className="h-10 w-full justify-center whitespace-nowrap rounded-xl px-3 text-xs font-medium sm:h-9 sm:w-auto sm:px-3.5 sm:text-sm"
            onClick={() => openDialog("full")}
          >
            <Sparkles size={15} className="shrink-0" />
            <span className="truncate">
              <span className="sm:hidden">{fr ? "Créer avec IA" : "Create with AI"}</span>
              <span className="hidden sm:inline">{t.charactersCreate}</span>
            </span>
          </Button>
        </div>
      </div>

      {error ? (
        <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
          <p className="min-w-0 break-words">{error}</p>
          <button
            type="button"
            onClick={() => setError(null)}
            className="shrink-0 rounded-md p-1 text-rose-600/80 hover:bg-[#1c1c19]/10 hover:text-[#1c1c19]"
            aria-label={fr ? "Fermer" : "Close"}
          >
            <X size={14} />
          </button>
        </div>
      ) : null}

      {/* LOADING SKELETON */}
      {initializing ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="overflow-hidden rounded-2xl bg-[#f8f9f4] ring-1 ring-[#1c1c19]/[0.06]"
              >
                <Skeleton className="aspect-[3/4] w-full rounded-none bg-[#1c1c19]/[0.05]" />
                <div className="space-y-2 p-3">
                  <Skeleton className="h-4 w-24 bg-[#1c1c19]/[0.06]" />
                  <Skeleton className="h-3 w-full bg-[#1c1c19]/[0.04]" />
                </div>
              </div>
            ))}
          </div>
          <div className="hidden rounded-2xl bg-[#f8f9f4] p-4 ring-1 ring-[#1c1c19]/[0.06] xl:block">
            <Skeleton className="aspect-[3/4] w-full rounded-xl bg-[#1c1c19]/[0.05]" />
            <Skeleton className="mt-4 h-9 w-full rounded-lg bg-[#1c1c19]/[0.05]" />
            <Skeleton className="mt-3 h-20 w-full rounded-lg bg-[#1c1c19]/[0.04]" />
          </div>
        </div>
      ) : characters.length === 0 ? (
        /* CLEAN FULL-WIDTH EMPTY STATE */
        <div className="relative overflow-hidden rounded-3xl bg-[#f8f9f4] px-5 py-12 ring-1 ring-[#1c1c19]/[0.07] sm:px-10 sm:py-16">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 h-64 w-[32rem] -translate-x-1/2 rounded-full bg-[#f4f9dd] blur-3xl"
          />
          <div className="relative mx-auto flex max-w-md flex-col items-center text-center">
            <CastingHeaderEmblem />
            <h2 className="mt-5 text-xl font-semibold tracking-tight text-[#1c1c19] sm:text-2xl">
              {fr ? "Votre casting est vide" : "Your cast is empty"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#6b6c66]">
              {fr
                ? "Ajoutez vos personnages pour les réutiliser dans vos histoires, vos séries et vos productions."
                : "Add your characters to reuse them across your stories, series, and productions."}
            </p>
          </div>
        </div>
      ) : (
        /* POPULATED WORKSPACE */
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_370px] xl:items-start">
          {/* LEFT: SEARCH, FILTERS & CASTING GRID */}
          <div className="min-w-0 space-y-4">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
              <div className="relative w-full sm:w-56 sm:shrink-0">
                <Search
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#86877f]"
                />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={fr ? "Rechercher un personnage..." : "Search characters..."}
                  className="h-9 rounded-xl border-[#1c1c19]/[0.08] bg-[#f8f9f4] pl-9 pr-8 text-[15px] text-[#1c1c19] placeholder:text-[#86877f] sm:text-sm"
                />
                {search ? (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    aria-label={fr ? "Effacer" : "Clear"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#86877f] hover:text-[#1c1c19]"
                  >
                    <X size={13} />
                  </button>
                ) : null}
              </div>

              {availableThemes.length > 1 ? (
                <div className="flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] sm:justify-end sm:pb-0 [&::-webkit-scrollbar]:hidden">
                  <button
                    type="button"
                    onClick={() => setThemeFilter("all")}
                    className={cn(
                      "shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors",
                      themeFilter === "all"
                        ? "bg-[#d1fe17] text-[#1c1c19]"
                        : "bg-[#f8f9f4] text-[#6b6c66] ring-1 ring-[#1c1c19]/[0.07] hover:text-[#1c1c19]",
                    )}
                  >
                    {fr ? "Tous" : "All"}
                  </button>
                  {availableThemes.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setThemeFilter(id)}
                      className={cn(
                        "shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors",
                        themeFilter === id
                          ? "bg-[#d1fe17] text-[#1c1c19]"
                          : "bg-[#f8f9f4] text-[#6b6c66] ring-1 ring-[#1c1c19]/[0.07] hover:text-[#1c1c19]",
                      )}
                    >
                      {themeById(id).name}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            {filtered.length === 0 ? (
              <div className="rounded-2xl bg-[#f8f9f4] px-6 py-12 text-center ring-1 ring-[#1c1c19]/[0.06]">
                <p className="text-sm font-medium text-[#1c1c19]">
                  {fr ? "Aucun personnage trouvé" : "No characters found"}
                </p>
                <p className="mt-1 text-xs text-[#6b6c66]">
                  {fr
                    ? "Essayez un autre mot-clé ou réinitialisez les filtres."
                    : "Try another keyword or reset filters."}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-4 rounded-xl"
                  onClick={() => {
                    setSearch("");
                    setThemeFilter("all");
                  }}
                >
                  {fr ? "Réinitialiser" : "Reset"}
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-3.5">
                {filtered.map((character) => {
                  const isActive = selected?.id === character.id;
                  const isUpload =
                    character.appearance.source === "upload" ||
                    character.appearance.source === "photo";
                  return (
                    <button
                      key={character.id}
                      type="button"
                      onClick={() => selectCharacter(character.id)}
                      className={cn(
                        "group relative flex flex-col overflow-hidden rounded-2xl bg-[#f8f9f4] text-left hf-motion ring-1",
                        isActive
                          ? "shadow-[0_10px_28px_rgba(28,28,25,0.12)] ring-[#1c1c19]"
                          : "ring-[#1c1c19]/[0.07] hover:ring-[#1c1c19]/20",
                      )}
                    >
                      <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#f3f4ef]">
                        <CharacterPortrait
                          assetId={character.reference_asset_id}
                          name={character.name}
                          className="transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#101114]/95 via-[#101114]/45 to-transparent" />
                        <span className="absolute left-2.5 top-2.5 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-medium text-[#e5e7eb] backdrop-blur-md ring-1 ring-white/10">
                          {isUpload ? "Photo" : "IA"}
                        </span>
                        <div className="absolute inset-x-3 bottom-2.5">
                          <p className="truncate text-sm font-semibold text-white">
                            {character.name}
                          </p>
                          <p className="truncate text-[11px] text-[#d1fe17]">
                            {themeById(character.appearance.theme).name}
                          </p>
                        </div>
                      </div>
                      <div className="px-3 py-2.5">
                        <p className="line-clamp-2 text-xs leading-4 text-[#6b6c66]">
                          {character.appearance.description ||
                            character.identity.personality ||
                            "—"}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT: STICKY INSPECTOR ("PLANCHE") — DESKTOP ONLY */}
          {selected && isDesktopInspector ? (
            <aside className="hidden overflow-hidden rounded-2xl bg-[#f8f9f4] ring-1 ring-[#1c1c19]/[0.08] xl:sticky xl:top-6 xl:block">
              {inspectorBody}
            </aside>
          ) : null}
        </div>
      )}

      {/* MOBILE / TABLET INSPECTOR MODAL */}
      <Dialog
        open={!isDesktopInspector && mobileSheetOpen && Boolean(selected)}
        onOpenChange={setMobileSheetOpen}
      >
        <DialogContent className="flex max-h-[calc(100vh-1.5rem)] flex-col gap-0 overflow-hidden border-[#1c1c19]/10 bg-[#f8f9f4] p-0 text-[#1c1c19] supports-[height:100dvh]:max-h-[calc(100dvh-1.5rem)] sm:max-w-md">
          <DialogHeader className="sr-only">
            <DialogTitle>{selected?.name ?? t.charactersSheet}</DialogTitle>
            <DialogDescription>{t.charactersLockedSheet}</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {inspectorBody}
          </div>
        </DialogContent>
      </Dialog>

      <CharacterCreateDialog
        open={open}
        onOpenChange={setOpen}
        mode={dialogMode}
        onCreate={createCharacter}
      />
    </div>
  );
}
