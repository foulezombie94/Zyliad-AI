import type { LucideIcon } from "lucide-react";
import {
  Clapperboard,
  Drama,
  Library,
  Megaphone,
  Projector,
  Scissors,
} from "lucide-react";

export type CategorySlug =
  | "series"
  | "video"
  | "production"
  | "edit"
  | "characters"
  | "content";

export type IconTone = "lime" | "gold" | "sky" | "violet" | "rose" | "mint";

export const categoryIcons: Record<CategorySlug, LucideIcon> = {
  series: Library,
  video: Clapperboard,
  production: Projector,
  edit: Scissors,
  characters: Drama,
  content: Megaphone,
};

export const categoryTones: Record<CategorySlug, IconTone> = {
  series: "lime",
  video: "lime",
  production: "sky",
  edit: "violet",
  characters: "rose",
  content: "mint",
};

export const categoryIconList = [
  categoryIcons.series,
  categoryIcons.video,
  categoryIcons.production,
  categoryIcons.edit,
  categoryIcons.characters,
  categoryIcons.content,
] as const;
