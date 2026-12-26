import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { AnimatedCursor, type CursorWaypoint } from "../components/AnimatedCursor";
import { EditorialPill, KineticLine } from "../components/KineticText";
import { ScreenStage } from "../components/ScreenStage";
import { StudioBackdrop } from "../components/StudioBackdrop";
import { EASE_EXPO_OUT, EASE_STUDIO, FONT_MONO, ZYLIAD_COLORS } from "../theme";

// Waypoints mapped to 1728x972 stage coordinates (0.9x of 1920x1080)
const STAGE_WAYPOINTS: readonly CursorWaypoint[] = [
  // Phase A: Click Prompt Box
  { frame: 18, x: 1120, y: 520 },
  { frame: 44, x: 1510, y: 175, click: true },
  // Phase B: Move to Video Model trigger (#video-model)
  { frame: 95, x: 1510, y: 175 },
  { frame: 120, x: 1520, y: 528, click: true },
  // Select Veo 3.1 Quality
  { frame: 152, x: 1520, y: 310, click: true },
  // Move to Photo Model trigger
  { frame: 184, x: 1520, y: 590, click: true },
  // Phase C: Move to Visual Theme trigger
  { frame: 224, x: 1520, y: 812, click: true },
  // Hold then transition to Ask Zyliad AI
  { frame: 270, x: 1520, y: 812 },
];

const ASK_WAYPOINTS: readonly CursorWaypoint[] = [
  { frame: 285, x: 760, y: 780 },
  { frame: 315, x: 648, y: 836, click: true },
  { frame: 345, x: 1280, y: 836, click: true },
];

export const Scene3AIGeneration = () => {
  const frame = useCurrentFrame();

  // Which screenshot layer inside /studio/video (0..280) vs /studio/ask (280..375)
  const askMix = interpolate(frame, [268, 286], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_EXPO_OUT,
  });

  // Video studio camera choreography:
  // 0-35: wide studio view
  // 35-105: smooth push-in onto Prompt + live center shot card
  // 105-268: pan & zoom into the right-hand AI model & theme inspector
  const videoCamScale = interpolate(
    frame,
    [0, 35, 105, 130, 268],
    [0.98, 1.14, 1.2, 1.52, 1.48],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: EASE_STUDIO,
    },
  );

  const videoCamX = interpolate(
    frame,
    [0, 35, 105, 130, 268],
    [0, -140, -180, -495, -495],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: EASE_STUDIO,
    },
  );

  const videoCamY = interpolate(
    frame,
    [0, 35, 105, 130, 268],
    [15, 25, 10, -25, -55],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: EASE_STUDIO,
    },
  );

  // Ask AI camera choreography (268..375): push smoothly into the prompt + 5-model pipeline bar
  const askCamScale = interpolate(frame, [268, 305, 375], [1.0, 1.22, 1.3], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_STUDIO,
  });

  const askCamY = interpolate(frame, [268, 305, 375], [20, -105, -130], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_STUDIO,
  });

  // Crossfade states inside /studio/video
  const promptFilledMix = interpolate(frame, [52, 66], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const videoModelsMix = interpolate(frame, [122, 130, 178, 186], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const imageModelsMix = interpolate(frame, [184, 192, 220, 228], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const themePickerMix = interpolate(frame, [224, 232, 268, 276], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const askPlusMenuMix = interpolate(frame, [316, 324], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Dynamic step label in top-left safe area
  let stepBadge = "02 · Prompt to Shot";
  let stepHeadline = "Describe any scene.";
  let chapterStart = 4;
  if (frame >= 115 && frame < 220) {
    stepBadge = "02 · Multi-Model Engine";
    stepHeadline = "Veo 3.1, Seedance 2, Nano Banana.";
    chapterStart = 115;
  } else if (frame >= 220 && frame < 268) {
    stepBadge = "02 · Visual Universes";
    stepHeadline = "Lock style & lighting.";
    chapterStart = 220;
  } else if (frame >= 268) {
    stepBadge = "02 · Ask Zyliad Agent";
    stepHeadline = "One prompt orchestrates the full pipeline.";
    chapterStart = 268;
  }

  return (
    <AbsoluteFill>
      <StudioBackdrop glowX={68} glowY={45} glowOpacity={0.12} />

      {/* Video Creation Stage */}
      <AbsoluteFill
        style={{
          display: "grid",
          placeItems: "center",
          opacity: 1 - askMix,
        }}
      >
        <ScreenStage
          screenshotPath="zyliad-video/screenshots/03-video-studio.png"
          width={1728}
          height={972}
          scale={videoCamScale}
          translateX={videoCamX}
          translateY={videoCamY}
          borderRadius={20}
        >
          {/* Prompt filled layer */}
          <ScreenStageLayer
            src="zyliad-video/screenshots/04-video-prompt.png"
            opacity={promptFilledMix}
          />
          <ScreenStageLayer
            src="zyliad-video/screenshots/05-video-models-menu.png"
            opacity={videoModelsMix}
          />
          <ScreenStageLayer
            src="zyliad-video/screenshots/06-video-image-models-menu.png"
            opacity={imageModelsMix}
          />
          <ScreenStageLayer
            src="zyliad-video/screenshots/07-video-theme-picker.png"
            opacity={themePickerMix}
          />

          <AnimatedCursor waypoints={STAGE_WAYPOINTS} visibleFrom={15} scale={0.95} />
        </ScreenStage>
      </AbsoluteFill>

      {/* Ask Zyliad AI Stage */}
      {askMix > 0 ? (
        <AbsoluteFill
          style={{
            display: "grid",
            placeItems: "center",
            opacity: askMix,
          }}
        >
          <ScreenStage
            screenshotPath="zyliad-video/screenshots/10-ask-ai.png"
            width={1728}
            height={972}
            scale={askCamScale}
            translateY={askCamY}
            borderRadius={20}
          >
            <ScreenStageLayer
              src="zyliad-video/screenshots/10b-ask-plus-menu.png"
              opacity={askPlusMenuMix}
            />
            <AnimatedCursor waypoints={ASK_WAYPOINTS} visibleFrom={280} scale={1} />
          </ScreenStage>
        </AbsoluteFill>
      ) : null}

      {/* Floating Editorial Callout (Top Left with subtle dark scrim) */}
      <div
        style={{
          position: "absolute",
          top: 40,
          left: 64,
          zIndex: 50,
          display: "flex",
          flexDirection: "column",
          gap: 10,
          padding: "14px 20px",
          borderRadius: 16,
          backgroundColor: "rgba(11, 13, 15, 0.84)",
          border: "1px solid rgba(255, 255, 255, 0.14)",
          backdropFilter: "blur(16px)",
          boxShadow: "0 20px 50px rgba(0, 0, 0, 0.55)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <EditorialPill label={stepBadge} startFrame={4} />
          <span
            style={{
              fontFamily: FONT_MONO,
              fontSize: 13,
              color: ZYLIAD_COLORS.lime,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
            }}
          >
            LIVE UI
          </span>
        </div>
        <KineticLine
          key={stepHeadline}
          text={stepHeadline}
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

import { Img, staticFile } from "remotion";

const ScreenStageLayer = ({
  src,
  opacity,
}: {
  readonly src: string;
  readonly opacity: number;
}) => {
  if (opacity <= 0.001) return null;
  return (
    <Img
      src={staticFile(src)}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        objectFit: "cover",
        opacity,
        pointerEvents: "none",
      }}
    />
  );
};
