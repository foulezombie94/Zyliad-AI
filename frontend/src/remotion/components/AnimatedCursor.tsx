import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { EASE_STUDIO, ZYLIAD_COLORS } from "../theme";

export type CursorWaypoint = {
  readonly frame: number;
  readonly x: number;
  readonly y: number;
  readonly click?: boolean;
};

export const AnimatedCursor = ({
  waypoints,
  scale = 1,
  visibleFrom = 0,
}: {
  readonly waypoints: readonly CursorWaypoint[];
  readonly scale?: number;
  readonly visibleFrom?: number;
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (waypoints.length === 0 || frame < visibleFrom) return null;

  let x = waypoints[0].x;
  let y = waypoints[0].y;

  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    if (frame >= a.frame && frame <= b.frame) {
      const t = interpolate(frame, [a.frame, b.frame], [0, 1], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
        easing: EASE_STUDIO,
      });
      x = a.x + (b.x - a.x) * t;
      y = a.y + (b.y - a.y) * t;
      break;
    }
    if (frame > b.frame) {
      x = b.x;
      y = b.y;
    }
  }

  // Find active click pulse
  let clickPress = 1;
  let rippleProgress = 0;
  let showRipple = false;

  for (const wp of waypoints) {
    if (!wp.click) continue;
    const dt = frame - wp.frame;
    if (dt >= 0 && dt < 22) {
      if (dt < 8) {
        clickPress = interpolate(dt, [0, 4, 8], [1, 0.82, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
      }
      rippleProgress = interpolate(dt, [0, 20], [0, 1], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      });
      showRipple = true;
    }
  }

  const appear = spring({
    frame: frame - visibleFrom,
    fps,
    config: { damping: 20, stiffness: 200 },
  });

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        translate: `${x}px ${y}px`,
        scale: `${appear * clickPress * scale}`,
        pointerEvents: "none",
        zIndex: 40,
      }}
    >
      {showRipple ? (
        <div
          style={{
            position: "absolute",
            left: -24,
            top: -24,
            width: 48,
            height: 48,
            borderRadius: 9999,
            border: `2.5px solid ${ZYLIAD_COLORS.lime}`,
            scale: `${interpolate(rippleProgress, [0, 1], [0.25, 1.9])}`,
            opacity: interpolate(rippleProgress, [0, 0.3, 1], [0.95, 0.7, 0]),
          }}
        />
      ) : null}

      {/* Crisp Studio Arrow Pointer */}
      <svg
        width="34"
        height="34"
        viewBox="0 0 28 28"
        fill="none"
        style={{
          filter: "drop-shadow(0 6px 14px rgba(0, 0, 0, 0.55))",
        }}
      >
        <path
          d="M5 3.5L22.5 14.2L14.2 16.3L10.4 24L5 3.5Z"
          fill="#ffffff"
          stroke="#0f1113"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <circle cx="5.5" cy="4" r="2.2" fill={ZYLIAD_COLORS.lime} />
      </svg>
    </div>
  );
};
