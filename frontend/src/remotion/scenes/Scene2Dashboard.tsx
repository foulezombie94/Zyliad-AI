import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AnimatedCursor, type CursorWaypoint } from "../components/AnimatedCursor";
import { EditorialPill, KineticLine } from "../components/KineticText";
import { ScreenStage } from "../components/ScreenStage";
import { StudioBackdrop } from "../components/StudioBackdrop";
import { EASE_EXPO_OUT, EASE_STUDIO, FONT_SANS, ZYLIAD_COLORS } from "../theme";

const DASHBOARD_WAYPOINTS: readonly CursorWaypoint[] = [
  { frame: 48, x: 1480, y: 820 },
  { frame: 96, x: 960, y: 390 },
  { frame: 132, x: 960, y: 390, click: true },
  { frame: 165, x: 960, y: 390 },
];

export const Scene2Dashboard = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({
    frame,
    fps,
    config: { damping: 24, stiffness: 120, mass: 0.9 },
  });

  // Smooth Framer-style settle from angled perspective to flat, then zoom toward Video Creation card
  const stageScale = interpolate(
    frame,
    [0, 38, 128, 215],
    [0.86, 0.95, 1.0, 1.46],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: EASE_STUDIO,
    },
  );

  const stageY = interpolate(frame, [0, 38, 128, 215], [90, 42, 32, 165], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_EXPO_OUT,
  });

  const stageX = interpolate(frame, [128, 215], [0, -35], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_STUDIO,
  });

  const rotateX = interpolate(enter, [0, 1], [10, 0]);

  const titleOpacity = interpolate(frame, [0, 18, 118, 146], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Subtle lime highlight border around Video Creation card right before click
  const cardHighlightOpacity = interpolate(frame, [95, 118, 150, 175], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill>
      <StudioBackdrop glowX={55} glowY={30} glowOpacity={0.1} />

      {/* Top Editorial Caption */}
      <div
        style={{
          position: "absolute",
          top: 46,
          left: 100,
          right: 100,
          zIndex: 20,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          opacity: titleOpacity,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <EditorialPill label="01 · Zyliad Studio" startFrame={6} />
          <div style={{ translate: "0px 2px" }}>
            <KineticLine
              text="Six creative rooms. One workspace."
              startFrame={10}
              duration={20}
              fontSize={36}
              fontWeight={600}
              color={ZYLIAD_COLORS.white}
            />
          </div>
        </div>
        <span
          style={{
            fontFamily: FONT_SANS,
            fontSize: 18,
            color: ZYLIAD_COLORS.muted,
          }}
        >
          Series · Video · Production · Editor · Cast
        </span>
      </div>

      {/* Centered Product Stage */}
      <AbsoluteFill
        style={{
          display: "grid",
          placeItems: "center",
        }}
      >
        <ScreenStage
          screenshotPath="zyliad-video/screenshots/02-studio-dashboard.png"
          width={1728}
          height={972}
          scale={stageScale}
          translateX={stageX}
          translateY={stageY}
          rotateX={rotateX}
          borderRadius={22}
        >
          {/* Real Video Creation card focus ring on the 1728x972 stage */}
          <div
            style={{
              position: "absolute",
              left: 718,
              top: 165,
              width: 484,
              height: 315,
              borderRadius: 16,
              border: `2.5px solid ${ZYLIAD_COLORS.lime}`,
              boxShadow: "0 0 40px rgba(209, 254, 23, 0.25)",
              opacity: cardHighlightOpacity,
              pointerEvents: "none",
            }}
          />

          <AnimatedCursor
            waypoints={DASHBOARD_WAYPOINTS}
            visibleFrom={45}
            scale={1.15}
          />
        </ScreenStage>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
