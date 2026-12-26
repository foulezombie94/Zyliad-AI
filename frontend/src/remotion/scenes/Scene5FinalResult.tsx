import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { EASE_EXPO_OUT, FONT_MONO, FONT_SANS, ZYLIAD_COLORS } from "../theme";

type ShotSpec = {
  readonly src: string;
  readonly start: number;
  readonly end: number;
  readonly headline: string;
  readonly subtitle: string;
  readonly zoomFrom: number;
  readonly zoomTo: number;
  readonly panX: number;
};

const SHOTS: readonly ShotSpec[] = [
  {
    src: "themes/realistic.jpg",
    start: 0,
    end: 86,
    headline: "Scripted.",
    subtitle: "“Rain hits the neon skyline as the courier crosses Shibuya.”",
    zoomFrom: 1.04,
    zoomTo: 1.15,
    panX: -18,
  },
  {
    src: "themes/micro-drama.jpg",
    start: 86,
    end: 172,
    headline: "Directed.",
    subtitle: "“Consistent characters, framing, and dramatic lighting.”",
    zoomFrom: 1.12,
    zoomTo: 1.03,
    panX: 20,
  },
  {
    src: "themes/anime.jpg",
    start: 172,
    end: 258,
    headline: "Voiced.",
    subtitle: "“Synced ElevenLabs narration, score, and crisp subtitles.”",
    zoomFrom: 1.05,
    zoomTo: 1.16,
    panX: -16,
  },
  {
    src: "categories/series.jpg",
    start: 258,
    end: 345,
    headline: "Delivered.",
    subtitle: "“Rendered at 1080p · Ready for homepage, Product Hunt & social.”",
    zoomFrom: 1.08,
    zoomTo: 1.18,
    panX: 0,
  },
];

export const Scene5FinalResult = () => {
  const frame = useCurrentFrame();

  const activeShot =
    SHOTS.find((shot) => frame >= shot.start && frame < shot.end) ?? SHOTS[SHOTS.length - 1];
  const local = frame - activeShot.start;
  const duration = activeShot.end - activeShot.start;

  const imgScale = interpolate(local, [0, duration], [activeShot.zoomFrom, activeShot.zoomTo], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const imgX = interpolate(local, [0, duration], [0, activeShot.panX], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const textY = interpolate(local, [0, 16], [42, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_EXPO_OUT,
  });
  const textOpacity = interpolate(local, [0, 10, duration - 10, duration], [0, 1, 1, 0.2], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const cutFlash = interpolate(local, [0, 6], [0.28, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Cinema 2.39:1 letterbox bars
  const barHeight = 76;

  return (
    <AbsoluteFill style={{ backgroundColor: ZYLIAD_COLORS.void }}>
      {/* Full-screen visual frame */}
      <AbsoluteFill style={{ overflow: "hidden" }}>
        <Img
          src={staticFile(activeShot.src)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            scale: `${imgScale}`,
            translate: `${imgX}px 0px`,
          }}
        />
        {/* Film contrast & atmospheric grade */}
        <AbsoluteFill
          style={{
            background:
              "linear-gradient(180deg, rgba(8,8,9,0.55) 0%, rgba(8,8,9,0.12) 45%, rgba(8,8,9,0.78) 100%)",
          }}
        />
        {/* Cut transient */}
        <AbsoluteFill
          style={{
            backgroundColor: "#ffffff",
            opacity: cutFlash,
            pointerEvents: "none",
          }}
        />
      </AbsoluteFill>

      {/* Top Cinema Letterbox Bar + Live Telemetry HUD */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: barHeight,
          backgroundColor: "#050506",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 72px",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: 9999,
              backgroundColor: ZYLIAD_COLORS.lime,
            }}
          />
          <span
            style={{
              fontFamily: FONT_MONO,
              fontSize: 13,
              letterSpacing: "0.14em",
              color: "#d8dce2",
            }}
          >
            ZYLIAD RENDER OUTPUT · 1920×1080 · 30 FPS
          </span>
        </div>
        <span
          style={{
            fontFamily: FONT_MONO,
            fontSize: 13,
            letterSpacing: "0.12em",
            color: ZYLIAD_COLORS.lime,
          }}
        >
          VEO 3.1 · NANO BANANA PRO · ELEVENLABS
        </span>
      </div>

      {/* Bottom Cinema Letterbox Bar */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: barHeight,
          backgroundColor: "#050506",
          borderTop: "1px solid rgba(255,255,255,0.08)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 72px",
        }}
      >
        <span
          style={{
            fontFamily: FONT_MONO,
            fontSize: 13,
            color: ZYLIAD_COLORS.muted,
            letterSpacing: "0.12em",
          }}
        >
          SHOT 0{SHOTS.indexOf(activeShot) + 1} / 0{SHOTS.length}
        </span>
        {/* Progress bar across Scene 5 */}
        <div
          style={{
            width: 340,
            height: 3,
            borderRadius: 99,
            backgroundColor: "rgba(255,255,255,0.12)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${interpolate(frame, [0, 345], [0, 100], { extrapolateRight: "clamp" })}%`,
              height: "100%",
              backgroundColor: ZYLIAD_COLORS.lime,
            }}
          />
        </div>
      </div>

      {/* Center-Left Kinetic Headline + Synced Film Subtitle */}
      <div
        style={{
          position: "absolute",
          left: 96,
          right: 96,
          bottom: 122,
          display: "flex",
          flexDirection: "column",
          gap: 18,
          opacity: textOpacity,
          translate: `0px ${textY}px`,
        }}
      >
        <div
          style={{
            fontFamily: FONT_SANS,
            fontSize: 96,
            fontWeight: 700,
            letterSpacing: "-0.045em",
            lineHeight: 1,
            color: ZYLIAD_COLORS.white,
            textShadow: "0 16px 48px rgba(0,0,0,0.7)",
          }}
        >
          {activeShot.headline}
        </div>
        <div
          style={{
            display: "inline-flex",
            alignSelf: "flex-start",
            padding: "10px 18px",
            borderRadius: 12,
            backgroundColor: "rgba(10, 11, 14, 0.78)",
            border: "1px solid rgba(255, 255, 255, 0.14)",
            backdropFilter: "blur(10px)",
          }}
        >
          <span
            style={{
              fontFamily: FONT_SANS,
              fontSize: 24,
              fontWeight: 500,
              color: "#f2f4f7",
              letterSpacing: "-0.01em",
            }}
          >
            {activeShot.subtitle}
          </span>
        </div>
      </div>
    </AbsoluteFill>
  );
};
