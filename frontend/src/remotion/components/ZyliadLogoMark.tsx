import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { FONT_SANS, ZYLIAD_COLORS } from "../theme";

const PIXEL_Z = [
  "11111111",
  "00000110",
  "00001100",
  "00011000",
  "00110000",
  "01100000",
  "11000000",
  "11111111",
] as const;

export const ZyliadLogoMark = ({
  size = 96,
  showWordmark = true,
  animatePixels = true,
  startFrame = 0,
}: {
  readonly size?: number;
  readonly showWordmark?: boolean;
  readonly animatePixels?: boolean;
  readonly startFrame?: number;
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const localFrame = Math.max(0, frame - startFrame);

  const containerScale = spring({
    frame: localFrame,
    fps,
    config: { damping: 24, stiffness: 180, mass: 0.8 },
  });

  const wordmarkOpacity = interpolate(localFrame, [14, 30], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const wordmarkX = interpolate(localFrame, [14, 32], [-18, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const rects: Array<{ x: number; y: number; order: number }> = [];
  let idx = 0;
  PIXEL_Z.forEach((row, y) => {
    [...row].forEach((cell, x) => {
      if (cell === "1") {
        rects.push({ x, y, order: idx });
        idx += 1;
      }
    });
  });

  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: size * 0.28,
        scale: animatePixels
          ? `${interpolate(containerScale, [0, 1], [0.82, 1])}`
          : "1",
      }}
    >
      <div
        style={{
          width: size,
          height: size,
          borderRadius: size * 0.24,
          backgroundColor: "rgba(209, 254, 23, 0.08)",
          border: "1px solid rgba(209, 254, 23, 0.28)",
          display: "grid",
          placeItems: "center",
          boxShadow: "0 20px 60px rgba(0, 0, 0, 0.65)",
        }}
      >
        <svg
          width={size * 0.62}
          height={size * 0.62}
          viewBox="0 0 8 8"
          shapeRendering="crispEdges"
        >
          {rects.map(({ x, y, order }) => {
            const pOpacity = animatePixels
              ? interpolate(localFrame, [order * 0.45, order * 0.45 + 6], [0, 1], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                })
              : 1;
            return (
              <rect
                key={`${x}-${y}`}
                x={x}
                y={y}
                width={1}
                height={1}
                fill={ZYLIAD_COLORS.lime}
                opacity={pOpacity}
              />
            );
          })}
        </svg>
      </div>

      {showWordmark ? (
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: size * 0.12,
            opacity: wordmarkOpacity,
            translate: `${wordmarkX}px 0px`,
          }}
        >
          <span
            style={{
              fontFamily: FONT_SANS,
              fontSize: size * 0.64,
              fontWeight: 700,
              letterSpacing: "-0.045em",
              color: ZYLIAD_COLORS.white,
              lineHeight: 1,
            }}
          >
            Zyliad
          </span>
          <span
            style={{
              fontFamily: FONT_SANS,
              fontSize: size * 0.34,
              fontWeight: 600,
              letterSpacing: "0.08em",
              color: ZYLIAD_COLORS.lime,
              textTransform: "uppercase",
            }}
          >
            AI
          </span>
        </div>
      ) : null}
    </div>
  );
};
