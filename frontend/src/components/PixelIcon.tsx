import { cn } from "@/lib/utils";

/**
 * Pixel-art icon system for the public landing (Pixel Art + Modular Grid +
 * Editorial Minimalism). Each glyph is an 8x8 matrix rendered as crisp SVG
 * squares (shape-rendering: crispEdges), so icons stay sharp at any size.
 */
const PIXEL_ART = {
  /** Stacked episodes — Séries */
  series: [
    "00000000",
    "11111111",
    "00000000",
    "11111111",
    "00000000",
    "11111111",
    "00000000",
    "00000000",
  ],
  /** Play triangle — Création vidéo */
  video: [
    "00000000",
    "01000000",
    "01100000",
    "01110000",
    "01111000",
    "01110000",
    "01100000",
    "01000000",
  ],
  /** Clapperboard — Production Studio */
  production: [
    "11111111",
    "10101010",
    "11111111",
    "11111111",
    "11111111",
    "11111111",
    "11111111",
    "00000000",
  ],
  /** Clips on a track — Éditeur vidéo */
  edit: [
    "00000000",
    "11100110",
    "11100110",
    "11100110",
    "00000000",
    "11001110",
    "11001110",
    "11001110",
  ],
  /** Head and shoulders — Character Studio */
  characters: [
    "00011000",
    "00011000",
    "00000000",
    "00111100",
    "01111110",
    "01100110",
    "01100110",
    "00000000",
  ],
  /** Grid of shelves — Bibliothèque de contenu */
  content: [
    "11100111",
    "11100111",
    "11100111",
    "00000000",
    "11100111",
    "11100111",
    "11100111",
    "00000000",
  ],
  /** Four-point star — accent / offer */
  star: [
    "00011000",
    "00011000",
    "11111111",
    "01111110",
    "00111100",
    "00111100",
    "01100110",
    "11000011",
  ],
  /** Brand mark — pixel Z */
  z: [
    "11111111",
    "00000110",
    "00001100",
    "00011000",
    "00110000",
    "01100000",
    "11000000",
    "11111111",
  ],
} as const;

export type PixelIconName = keyof typeof PIXEL_ART;

export function PixelIcon({
  name,
  className,
}: {
  name: PixelIconName;
  className?: string;
}) {
  const rows = PIXEL_ART[name];
  const size = rows[0]?.length ?? 8;
  return (
    <svg
      viewBox={`0 0 ${size} ${rows.length}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      fill="currentColor"
      className={cn("shrink-0", className)}
    >
      {rows.flatMap((row, y) =>
        [...row].map((cell, x) =>
          cell === "1" ? (
            <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} />
          ) : null,
        ),
      )}
    </svg>
  );
}