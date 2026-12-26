"use client";

import Image from "next/image";
import { FormEvent, useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { PipelineModelMark } from "@/components/PipelineModelMark";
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { fileToBase64 } from "@/lib/file";
import { DEFAULT_PIPELINE, PIPELINE_MODELS, pipelineModel } from "@/lib/pipeline-models";
import { SERIES_VIDEO_THEMES, THEME_IMAGES, themeById, type ThemeId } from "@/lib/themes";
import { cn } from "@/lib/utils";

export type CharacterDraft = {
  name: string;
  appearance: string;
  theme?: ThemeId;
  image_model: string;
  source: "description" | "upload";
  image_base64?: string;
  image_mime?: string;
  generate_portrait?: boolean;
};

export function CharacterCreateDialog({
  open,
  onOpenChange,
  lockedTheme,
  mode = "full",
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lockedTheme?: ThemeId;
  mode?: "full" | "simple";
  onCreate: (draft: CharacterDraft) => Promise<void>;
}) {
  const { locale, t } = useLanguage();
  const isSimple = mode === "simple";
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [appearance, setAppearance] = useState("");
  const [theme, setTheme] = useState<ThemeId | "none">(lockedTheme ?? "none");
  const [imageModel, setImageModel] = useState(DEFAULT_PIPELINE.image);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const selectedModel = pipelineModel("image", imageModel);

  function reset() {
    setName("");
    setAppearance("");
    setTheme(lockedTheme ?? "none");
    setImageModel(DEFAULT_PIPELINE.image);
    setFile(null);
    setPreview(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2 || appearance.trim().length < 2) {
      setError(t.charactersRequired);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const image = file ? await fileToBase64(file) : null;
      const chosenTheme = isSimple
        ? lockedTheme
        : lockedTheme ?? (theme === "none" ? undefined : theme);
      await onCreate({
        name: name.trim(),
        appearance: appearance.trim(),
        theme: chosenTheme,
        image_model: imageModel,
        source: image ? "upload" : "description",
        image_base64: image?.base64,
        image_mime: image?.mime,
        generate_portrait: isSimple ? Boolean(image) : true,
      });
      reset();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  const chosenThemeMeta = theme !== "none" ? themeById(theme) : null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="flex max-h-[calc(100vh-1.5rem)] flex-col gap-0 overflow-hidden border-[#1c1c19]/10 bg-[#ffffff] p-0 text-[#1c1c19] supports-[height:100dvh]:max-h-[calc(100dvh-1.5rem)] sm:max-w-lg">
        <DialogHeader className="shrink-0 border-b border-[#1c1c19]/[0.08] px-4 py-3.5 text-left sm:px-5 sm:py-4">
          <DialogTitle className="text-base sm:text-lg">
            {isSimple
              ? locale === "en"
                ? "Add character"
                : "Ajouter un personnage"
              : t.charactersCreate}
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            {isSimple
              ? locale === "en"
                ? "Just name, photo and description — no AI generation."
                : "Juste nom, photo et description — sans IA."
              : locale === "en"
                ? "Name and description are required. Photo and theme are optional."
                : "Nom et description obligatoires. Photo et thème optionnels."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
            <div className="grid gap-1.5">
              <Label htmlFor="character-create-file">
                {isSimple
                  ? locale === "en"
                    ? "Photo"
                    : "Photo"
                  : t.charactersImageOptional}
              </Label>
              <input
                ref={fileInputRef}
                id="character-create-file"
                type="file"
                hidden
                accept="image/png,image/jpeg,image/webp,image/heic,image/heif,image/*"
                onChange={(event) => {
                  const chosen = event.target.files?.[0] ?? null;
                  setFile(chosen);
                  setError(null);
                }}
              />
              {preview ? (
                <div className="relative overflow-hidden rounded-xl bg-[#ffffff] ring-1 ring-[#1c1c19]/[0.12]">
                  <img
                    src={preview}
                    alt=""
                    className="mx-auto max-h-48 w-full object-contain sm:max-h-52"
                  />
                  <div className="flex items-center justify-between gap-2 border-t border-[#1c1c19]/[0.08] px-3 py-2">
                    <span className="min-w-0 truncate text-xs text-[#55564f]">
                      {file?.name}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="h-7 rounded-lg px-2.5 text-xs"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        {locale === "en" ? "Change" : "Changer"}
                      </Button>
                      <button
                        type="button"
                        aria-label={t.askRemoveFile}
                        onClick={() => {
                          setFile(null);
                          if (fileInputRef.current) fileInputRef.current.value = "";
                        }}
                        className="grid size-7 place-items-center rounded-lg bg-[#1c1c19]/[0.06] text-[#55564f] transition-colors hover:bg-[#1c1c19]/[0.12] hover:text-[#1c1c19]"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#1c1c19]/[0.16] bg-[#ffffff] px-4 py-5 text-center outline-none transition-colors hover:border-[#1c1c19]/35 hover:bg-[#1c1c19]/[0.03] focus-visible:border-[#0b83e6] active:bg-[#1c1c19]/[0.05]"
                >
                  <span className="grid size-9 place-items-center rounded-xl bg-[#eaf3c4] text-[#55750a]">
                    <ImagePlus size={18} />
                  </span>
                  <span className="text-sm font-medium text-[#1c1c19]">
                    {locale === "en" ? "Import a photo" : "Importer une photo"}
                  </span>
                  <span className="text-[11px] text-[#6b6c66]">
                    {locale === "en"
                      ? "PNG, JPG or WebP — auto-optimized"
                      : "PNG, JPG ou WebP — optimisée automatiquement"}
                  </span>
                </button>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="character-create-name">{t.characterName}</Label>
              <Input
                id="character-create-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                minLength={2}
                placeholder={locale === "en" ? "e.g. Lina" : "ex : Lina"}
                className="text-[16px] sm:text-sm"
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="character-create-look">{t.charactersDescription}</Label>
              <Textarea
                id="character-create-look"
                className="min-h-24 text-[16px] sm:text-sm"
                placeholder={t.charactersDescriptionHint}
                value={appearance}
                onChange={(event) => setAppearance(event.target.value)}
                required
                minLength={2}
              />
            </div>

            {!isSimple ? (
              <div className={cn("grid gap-3", !file && "sm:grid-cols-2")}>
                <div className="grid gap-1.5">
                  <Label htmlFor="character-theme">
                    {locale === "en" ? "Theme (optional)" : "Thème (optionnel)"}
                  </Label>
                  {lockedTheme ? (
                    <div className="flex h-10 items-center gap-2 rounded-lg bg-[#ffffff] px-2.5 ring-1 ring-[#1c1c19]/52">
                      <div className="relative size-6 shrink-0 overflow-hidden rounded">
                        <Image
                          src={THEME_IMAGES[lockedTheme]}
                          alt=""
                          fill
                          quality={75}
                          className="object-cover"
                          sizes="48px"
                        />
                      </div>
                      <p className="truncate text-xs text-[#1c1c19]">{themeById(lockedTheme).name}</p>
                    </div>
                  ) : (
                    <Select
                      value={theme}
                      onValueChange={(value) => setTheme(value as ThemeId | "none")}
                    >
                      <SelectTrigger id="character-theme" className="h-10 w-full bg-[#ffffff]">
                        <SelectValue>
                          {chosenThemeMeta ? (
                            <span className="flex min-w-0 items-center gap-2">
                              <span className="relative size-5 shrink-0 overflow-hidden rounded">
                                <Image
                                  src={THEME_IMAGES[chosenThemeMeta.id]}
                                  alt=""
                                  fill
                                  quality={75}
                                  className="object-cover"
                                  sizes="40px"
                                />
                              </span>
                              <span className="truncate text-xs text-[#1c1c19] sm:text-sm">
                                {chosenThemeMeta.name}
                              </span>
                            </span>
                          ) : (
                            <span className="text-xs text-[#6b6c66] sm:text-sm">
                              {locale === "en" ? "No theme" : "Aucun thème"}
                            </span>
                          )}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent position="popper" align="start" className="max-h-60 w-[var(--radix-select-trigger-width)]">
                        <SelectGroup>
                          <SelectItem value="none">
                            <span className="text-xs text-[#6b6c66] sm:text-sm">
                              {locale === "en" ? "No theme" : "Aucun thème"}
                            </span>
                          </SelectItem>
                          {SERIES_VIDEO_THEMES.map((item) => (
                            <SelectItem key={item.id} value={item.id}>
                              <span className="flex items-center gap-2">
                                <span className="relative size-5 shrink-0 overflow-hidden rounded">
                                  <Image
                                    src={THEME_IMAGES[item.id]}
                                    alt=""
                                    fill
                                    quality={75}
                                    className="object-cover"
                                    sizes="40px"
                                  />
                                </span>
                                <span className="truncate text-xs sm:text-sm">{item.name}</span>
                              </span>
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  )}
                </div>

                {!file ? (
                  <div className="grid gap-1.5">
                    <Label htmlFor="character-image-model">{t.seriesImageModel}</Label>
                    <Select value={imageModel} onValueChange={setImageModel}>
                      <SelectTrigger id="character-image-model" aria-label={t.seriesImageModel} className="h-10 w-full bg-[#ffffff]">
                        <SelectValue>
                          <span className="flex min-w-0 items-center gap-2">
                            <PipelineModelMark model={selectedModel} className="size-5 shrink-0 rounded-md" />
                            <span className="truncate text-xs text-[#1c1c19] sm:text-sm">{selectedModel.name}</span>
                          </span>
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent position="popper" align="start" className="w-[var(--radix-select-trigger-width)]">
                        <SelectGroup>
                          {PIPELINE_MODELS.image.map((item) => (
                            <SelectItem key={item.id} value={item.id}>
                              <span className="flex items-center gap-2">
                                <PipelineModelMark model={item} className="size-5 shrink-0 rounded-md" />
                                <span className="flex min-w-0 flex-col">
                                  <span className="truncate text-xs sm:text-sm">{item.name}</span>
                                  <span className="text-[11px] text-[#6b6c66]">
                                    {locale === "en" ? item.hintEn : item.hintFr}
                                  </span>
                                </span>
                              </span>
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}
              </div>
            ) : null}

            {error ? <p className="text-sm text-[#d3182a]">{error}</p> : null}
          </div>

          <DialogFooter className="m-0 shrink-0 rounded-b-xl border-t border-[#1c1c19]/[0.08] bg-[#ffffff] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-3.5">
            <Button type="submit" variant="brand" className="w-full rounded-xl sm:w-auto" disabled={loading}>
              {loading
                ? locale === "en"
                  ? "Saving..."
                  : "Ajout..."
                : isSimple
                  ? locale === "en"
                    ? "Add character"
                    : "Ajouter"
                  : t.charactersCreate}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
