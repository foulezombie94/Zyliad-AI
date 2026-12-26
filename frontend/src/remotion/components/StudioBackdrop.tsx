import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { ZYLIAD_COLORS } from "../theme";

export const StudioBackdrop = ({
  glowX = 50,
  glowY = 42,
  glowOpacity = 0.11,
  gridOpacity = 0.055,
}: {
  readonly glowX?: number;
  readonly glowY?: number;
  readonly glowOpacity?: number;
  readonly gridOpacity?: number;
}) => {
  const frame = useCurrentFrame();
  const breath = interpolate(Math.sin(frame * 0.04), [-1, 1], [0.88, 1.12]);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: ZYLIAD_COLORS.void,
        overflow: "hidden",
      }}
    >
      {/* Subtle studio dot grid matching .hf-dot-grid */}
      <AbsoluteFill
        style={{
          backgroundImage: `radial-gradient(rgba(255,255,255,${gridOpacity}) 1px, transparent 1px)`,
          backgroundSize: "24px 24px",
        }}
      />
      {/* Deep charcoal atmospheric radial lift */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${glowX}% ${glowY}%, rgba(209, 254, 23, ${glowOpacity * breath}) 0%, rgba(209, 254, 23, 0.02) 34%, transparent 66%)`,
        }}
      />
      {/* Editorial edge vignette */}
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(ellipse at center, transparent 52%, rgba(0, 0, 0, 0.72) 100%)",
        }}
      />
    </AbsoluteFill>
  );
};
