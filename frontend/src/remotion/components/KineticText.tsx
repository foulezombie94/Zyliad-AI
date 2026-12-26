import { interpolate, useCurrentFrame } from "remotion";
import { EASE_EXPO_OUT, FONT_SANS, ZYLIAD_COLORS } from "../theme";

export const KineticLine = ({
  text,
  startFrame = 0,
  duration = 22,
  fontSize = 96,
  fontWeight = 650,
  color = ZYLIAD_COLORS.white,
  letterSpacing = "-0.045em",
  lineHeight = 1.04,
}: {
  readonly text: string;
  readonly startFrame?: number;
  readonly duration?: number;
  readonly fontSize?: number;
  readonly fontWeight?: number;
  readonly color?: string;
  readonly letterSpacing?: string;
  readonly lineHeight?: number;
}) => {
  const frame = useCurrentFrame();
  const local = frame - startFrame;

  const progress = interpolate(local, [0, duration], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_EXPO_OUT,
  });

  const yOffset = interpolate(progress, [0, 1], [fontSize * 1.15, 0]);
  const opacity = interpolate(local, [0, duration * 0.45], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div style={{ overflow: "hidden", paddingBottom: fontSize * 0.08 }}>
      <div
        style={{
          fontFamily: FONT_SANS,
          fontSize,
          fontWeight,
          letterSpacing,
          lineHeight,
          color,
          opacity,
          translate: `0px ${yOffset}px`,
        }}
      >
        {text}
      </div>
    </div>
  );
};

export const EditorialPill = ({
  label,
  startFrame = 0,
  accentDot = true,
}: {
  readonly label: string;
  readonly startFrame?: number;
  readonly accentDot?: boolean;
}) => {
  const frame = useCurrentFrame();
  const local = frame - startFrame;

  const opacity = interpolate(local, [0, 16], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const y = interpolate(local, [0, 18], [14, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_EXPO_OUT,
  });

  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 10,
        padding: "10px 18px",
        borderRadius: 9999,
        backgroundColor: "rgba(24, 25, 28, 0.86)",
        border: "1px solid rgba(255, 255, 255, 0.14)",
        backdropFilter: "blur(12px)",
        opacity,
        translate: `0px ${y}px`,
      }}
    >
      {accentDot ? (
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: 9999,
            backgroundColor: ZYLIAD_COLORS.lime,
          }}
        />
      ) : null}
      <span
        style={{
          fontFamily: FONT_SANS,
          fontSize: 18,
          fontWeight: 500,
          letterSpacing: "0.02em",
          color: "#e6e8ec",
        }}
      >
        {label}
      </span>
    </div>
  );
};
