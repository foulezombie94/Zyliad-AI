import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { StudioBackdrop } from "../components/StudioBackdrop";
import { EditorialPill, KineticLine } from "../components/KineticText";
import { ZyliadLogoMark } from "../components/ZyliadLogoMark";
import { EASE_EXPO_OUT, FONT_MONO, ZYLIAD_COLORS } from "../theme";

export const Scene1Intro = () => {
  const frame = useCurrentFrame();

  const sweepX = interpolate(frame, [10, 95], [-600, 2200], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_EXPO_OUT,
  });

  const dividerWidth = interpolate(frame, [34, 72], [0, 320], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_EXPO_OUT,
  });

  const subOpacity = interpolate(frame, [46, 62], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const cameraScale = interpolate(frame, [0, 165], [0.97, 1.03], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill>
      <StudioBackdrop glowX={50} glowY={38} glowOpacity={0.14} />

      {/* Subtle diagonal anamorphic light sweep */}
      <div
        style={{
          position: "absolute",
          top: -200,
          left: 0,
          width: 340,
          height: 1500,
          translate: `${sweepX}px 0px`,
          rotate: "18deg",
          background:
            "linear-gradient(90deg, transparent 0%, rgba(209, 254, 23, 0.06) 50%, transparent 100%)",
          pointerEvents: "none",
        }}
      />

      <AbsoluteFill
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "0 120px",
          scale: `${cameraScale}`,
        }}
      >
        <div style={{ marginBottom: 42 }}>
          <ZyliadLogoMark size={84} showWordmark animatePixels startFrame={2} />
        </div>

        <div style={{ textAlign: "center" }}>
          <KineticLine
            text="Turn ideas"
            startFrame={22}
            duration={24}
            fontSize={112}
            fontWeight={700}
            color={ZYLIAD_COLORS.white}
          />
          <KineticLine
            text="into films."
            startFrame={34}
            duration={24}
            fontSize={112}
            fontWeight={700}
            color={ZYLIAD_COLORS.lime}
          />
        </div>

        <div
          style={{
            width: dividerWidth,
            height: 1,
            marginTop: 34,
            marginBottom: 26,
            background:
              "linear-gradient(90deg, transparent 0%, rgba(209, 254, 23, 0.65) 50%, transparent 100%)",
          }}
        />

        <div style={{ display: "flex", alignItems: "center", gap: 16, opacity: subOpacity }}>
          <EditorialPill label="AI Film Production Studio" startFrame={46} />
          <span
            style={{
              fontFamily: FONT_MONO,
              fontSize: 15,
              letterSpacing: "0.14em",
              color: "#aeb3bc",
              textTransform: "uppercase",
            }}
          >
            SCRIPT · SHOTS · EDIT
          </span>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
