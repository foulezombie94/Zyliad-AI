/**
 * Decorative pixel-art glyphs floating around the auth card (desktop only).
 * Pure CSS-positioned, crisp SVG squares — hidden from assistive tech.
 */
const Z_ROWS = [
  "11111111",
  "00000110",
  "00001100",
  "00011000",
  "00110000",
  "01100000",
  "11000000",
  "11111111",
];

const Z_COLORS = [
  "#60a5fa",
  "#4f7cff",
  "#3d6dfb",
  "#315bfa",
  "#2a54f0",
  "#2449e2",
  "#1f46d6",
  "#1e40af",
];

const GEM_ROWS = [
  "0001000",
  "0011100",
  "0111110",
  "1111111",
  "0111110",
  "0011100",
  "0001000",
];

const GEM_COLORS = [
  "#dbeafe",
  "#bfdbfe",
  "#93c5fd",
  "#60a5fa",
  "#3b82f6",
  "#2563eb",
  "#1d4ed8",
];

function PixelGlyph({
  rows,
  colors,
  className,
}: {
  rows: string[];
  colors: string[];
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox={`0 0 ${rows[0].length} ${rows.length}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      {rows.flatMap((row, y) =>
        [...row].map((cell, x) =>
          cell === "1" ? (
            <rect
              key={`${x}-${y}`}
              x={x}
              y={y}
              width="1"
              height="1"
              fill={colors[y]}
            />
          ) : null,
        ),
      )}
    </svg>
  );
}

export function AuthDecor() {
  return (
    <div className="zy-auth-deco" aria-hidden="true">
      <PixelGlyph
        className="zy-auth-deco-z"
        rows={Z_ROWS}
        colors={Z_COLORS}
      />
      <PixelGlyph
        className="zy-auth-deco-gem"
        rows={GEM_ROWS}
        colors={GEM_COLORS}
      />
      <span className="zy-auth-deco-bit zy-auth-deco-bit-a" />
      <span className="zy-auth-deco-bit zy-auth-deco-bit-b" />
      <span className="zy-auth-deco-bit zy-auth-deco-bit-c" />
      <span className="zy-auth-deco-bit zy-auth-deco-bit-d" />
    </div>
  );
}
