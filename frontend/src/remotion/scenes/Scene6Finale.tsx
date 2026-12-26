import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { KineticLine } from "../components/KineticText";
import { StudioBackdrop } from "../components/StudioBackdrop";
import { ZyliadLogoMark } from "../components/ZyliadLogoMark";
import { EASE_EXPO_OUT, FONT_MONO, FONT_SANS, ZYLIAD_COLORS } from "../theme";

export const Scene6Finale = () => {
  const frame = useCurrentFrame();

  const lockupOpacity = interpolate(frame, [46, 66], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const lockupY = interpolate(frame, [46, 68], [22, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_EXPO_OUT,
  });

  const footerOpacity = interpolate(frame, [66, 86], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const scale = interpolate(frame, [0, 180], [0.98, 1.02], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill>
      <StudioBackdrop glowX={50} glowY={48} glowOpacity={0.15} />

      <AbsoluteFill
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "0 120px",
          scale: `${scale}`,
        }}
      >
        <div style={{ textAlign: "center" }}>
          <KineticLine
            text="Your vision. Your film."
            startFrame={8}
            duration={24}
            fontSize={92}
            fontWeight={700}
            color={ZYLIAD_COLORS.white}
          />
          <KineticLine
            text="Powered by Zyliad AI."
            startFrame={22}
            duration={24}
            fontSize={92}
            fontWeight={700}
            color={ZYLIAD_COLORS.lime}
          />
        </div>

        <div
          style={{
            marginTop: 52,
            opacity: lockupOpacity,
            translate: `0px ${lockupY}px`,
          }}
        >
          <ZyliadLogoMark size={74} showWordmark animatePixels startFrame={44} />
        </div>

        <div
          style={{
            marginTop: 32,
            display: "flex",
            alignItems: "center",
            gap: 20,
            opacity: footerOpacity,
          }}
        >
          <span
            style={{
              fontFamily: FONT_SANS,
              fontSize: 22,
              fontWeight: 500,
              color: "#d4d7dd",
              letterSpacing: "-0.01em",
            }}
          >
            zyliad.ai
          </span>
          <span
            style={{
              width: 4,
              height: 4,
              borderRadius: 9999,
              backgroundColor: ZYLIAD_COLORS.lime,
            }}
          />
          <span
            style={{
              fontFamily: FONT_MONO,
              fontSize: 15,
              color: ZYLIAD_COLORS.muted,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
            }}
          >
            120 Free Studio Credits
          </span>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
