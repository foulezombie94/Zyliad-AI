import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { AnimatedCursor, type CursorWaypoint } from "../components/AnimatedCursor";
import { EditorialPill, KineticLine } from "../components/KineticText";
import { ScreenStage } from "../components/ScreenStage";
import { StudioBackdrop } from "../components/StudioBackdrop";
import { EASE_EXPO_OUT, EASE_STUDIO, FONT_MONO, ZYLIAD_COLORS } from "../theme";

const EDITOR_WAYPOINTS: readonly CursorWaypoint[] = [
  { frame: 135, x: 540, y: 790 },
  { frame: 175, x: 375, y: 790, click: true },
  { frame: 225, x: 930, y: 420 },
  { frame: 265, x: 315, y: 105, click: true },
  { frame: 315, x: 1620, y: 310 },
];

export const Scene4Workflow = () => {
  const frame = useCurrentFrame();

  // Sub-beats inside 435 frames:
  // 0..115: Production Studio 3-step pipeline (09-production.png)
  // 115..335: Multi-track Video Editor (13b-editor-populated.png -> 13c-editor-fx.png)
  // 335..435: Content Library Multi-Format Export (14-content.png)

  const editorMix = interpolate(frame, [108, 124], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_EXPO_OUT,
  });

  const fxTabMix = interpolate(frame, [264, 276], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const contentMix = interpolate(frame, [328, 344], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_EXPO_OUT,
  });

  // Production pipeline camera
  const prodScale = interpolate(frame, [0, 115], [1.02, 1.32], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_STUDIO,
  });
  const prodX = interpolate(frame, [0, 115], [80, -40], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_STUDIO,
  });

  // Editor camera: wide -> zoom down-left to Timeline -> sweep to 16:9 Preview -> slide right to FX/Properties
  const editorScale = interpolate(
    frame,
    [115, 165, 215, 275, 330],
    [0.98, 1.58, 1.36, 1.32, 1.24],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: EASE_STUDIO,
    },
  );
  const editorX = interpolate(
    frame,
    [115, 165, 215, 275, 330],
    [0, 320, 40, -140, -240],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: EASE_STUDIO,
    },
  );
  const editorY = interpolate(
    frame,
    [115, 165, 215, 275, 330],
    [25, -295, 30, 55, 45],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: EASE_STUDIO,
    },
  );

  // Content library camera
  const contentScale = interpolate(frame, [335, 435], [0.96, 1.14], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_STUDIO,
  });

  let badge = "03 · Production Pipeline";
  let headline = "Story, shots, and voice in sync.";
  let chapterStart = 4;
  if (frame >= 115 && frame < 260) {
    badge = "03 · Multi-Track Editor";
    headline = "Cut, grade, and subtitle on timeline.";
    chapterStart = 115;
  } else if (frame >= 260 && frame < 332) {
    badge = "03 · Real-Time FX";
    headline = "Transitions, pacing, and export at 1080p.";
    chapterStart = 260;
  } else if (frame >= 332) {
    badge = "03 · Every Format";
    headline = "9:16 Shorts. 16:9 Cinema. 1:1 Social.";
    chapterStart = 332;
  }

  // Place callout at bottom-right during Editor view so it never obscures the Editor top bar or left timeline
  const isEditorActive = frame >= 115 && frame < 332;

  return (
    <AbsoluteFill>
      <StudioBackdrop glowX={38} glowY={55} glowOpacity={0.11} />

      {/* 1. Production Studio */}
      {editorMix < 1 ? (
        <AbsoluteFill
          style={{
            display: "grid",
            placeItems: "center",
            opacity: 1 - editorMix,
          }}
        >
          <ScreenStage
            screenshotPath="zyliad-video/screenshots/09-production.png"
            width={1728}
            height={972}
            scale={prodScale}
            translateX={prodX}
            translateY={15}
            borderRadius={20}
          />
        </AbsoluteFill>
      ) : null}

      {/* 2. Multi-Track Video Editor */}
      {editorMix > 0 && contentMix < 1 ? (
        <AbsoluteFill
          style={{
            display: "grid",
            placeItems: "center",
            opacity: editorMix * (1 - contentMix),
          }}
        >
          <ScreenStage
            screenshotPath="zyliad-video/screenshots/13b-editor-populated.png"
            width={1728}
            height={972}
            scale={editorScale}
            translateX={editorX}
            translateY={editorY}
            borderRadius={20}
          >
            {fxTabMix > 0 ? (
              <Img
                src={staticFile("zyliad-video/screenshots/13c-editor-fx.png")}
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  opacity: fxTabMix,
                  pointerEvents: "none",
                }}
              />
            ) : null}
            <AnimatedCursor waypoints={EDITOR_WAYPOINTS} visibleFrom={125} scale={1.05} />
          </ScreenStage>
        </AbsoluteFill>
      ) : null}

      {/* 3. Content Library Multi-Format */}
      {contentMix > 0 ? (
        <AbsoluteFill
          style={{
            display: "grid",
            placeItems: "center",
            opacity: contentMix,
          }}
        >
          <ScreenStage
            screenshotPath="zyliad-video/screenshots/14-content.png"
            width={1728}
            height={972}
            scale={contentScale}
            translateY={20}
            borderRadius={20}
          />
        </AbsoluteFill>
      ) : null}

      {/* Floating Editorial Callout */}
      <div
        style={{
          position: "absolute",
          top: isEditorActive ? undefined : 44,
          bottom: isEditorActive ? 48 : undefined,
          left: isEditorActive ? undefined : 64,
          right: isEditorActive ? 64 : undefined,
          zIndex: 50,
          display: "flex",
          flexDirection: "column",
          gap: 10,
          padding: "14px 20px",
          borderRadius: 16,
          backgroundColor: "rgba(11, 13, 15, 0.88)",
          border: "1px solid rgba(255, 255, 255, 0.14)",
          backdropFilter: "blur(16px)",
          boxShadow: "0 20px 50px rgba(0, 0, 0, 0.55)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <EditorialPill label={badge} startFrame={0} />
          <span
            style={{
              fontFamily: FONT_MONO,
              fontSize: 13,
              color: ZYLIAD_COLORS.muted,
              letterSpacing: "0.08em",
            }}
          >
            WORKFLOW
          </span>
        </div>
        <KineticLine
          key={headline}
          text={headline}
          startFrame={chapterStart}
          duration={16}
          fontSize={32}
          fontWeight={650}
          color={ZYLIAD_COLORS.white}
        />
      </div>
    </AbsoluteFill>
  );
};
