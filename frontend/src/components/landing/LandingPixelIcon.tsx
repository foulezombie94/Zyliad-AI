"use client";

import {
  CameraIcon,
  CloseIcon,
  EditIcon,
  FilmIcon,
  ImagesIcon,
  LayersIcon,
  MenuIcon,
  PlayIcon,
  SparklesIcon,
  UsersIcon,
  VideoIcon,
} from "@pixelitup/react";
import { cn } from "@/lib/utils";
import type { LandingIconName } from "@/components/landing/landingCopy";

const PIXELITUP_ICONS = {
  video: VideoIcon,
  series: LayersIcon,
  production: CameraIcon,
  edit: EditIcon,
  characters: UsersIcon,
  content: ImagesIcon,
  star: SparklesIcon,
  film: PlayIcon,
  menu: MenuIcon,
  close: CloseIcon,
} as const;

const Z_MARK = [
  "11111111",
  "00000110",
  "00001100",
  "00011000",
  "00110000",
  "01100000",
  "11000000",
  "11111111",
];

function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 8 8"
      shapeRendering="crispEdges"
      aria-hidden="true"
      fill="currentColor"
      className={cn("shrink-0", className)}
    >
      {Z_MARK.flatMap((row, y) =>
        [...row].map((cell, x) =>
          cell === "1" ? (
            <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} />
          ) : null,
        ),
      )}
    </svg>
  );
}

export function LandingPixelIcon({
  name,
  className,
}: {
  name: LandingIconName;
  className?: string;
}) {
  if (name === "z") {
    return <BrandMark className={className} />;
  }

  const Icon = PIXELITUP_ICONS[name];
  return (
    <Icon
      size={32}
      animate={false}
      className={cn("shrink-0", className)}
    />
  );
}
