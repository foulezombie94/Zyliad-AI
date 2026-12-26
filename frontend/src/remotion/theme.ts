import { loadFont as loadGeist } from "@remotion/google-fonts/Geist";
import { loadFont as loadGeistMono } from "@remotion/google-fonts/GeistMono";
import { Easing } from "remotion";

const geist = loadGeist("normal", {
  weights: ["400", "500", "600", "700"],
  subsets: ["latin"],
});

const geistMono = loadGeistMono("normal", {
  weights: ["400", "500"],
  subsets: ["latin"],
});

export const FONT_SANS = geist.fontFamily;
export const FONT_MONO = geistMono.fontFamily;

export const ZYLIAD_COLORS = {
  void: "#080809",
  canvas: "#0f1113",
  surface: "#131416",
  elevated: "#18191c",
  card: "#1c1e21",
  secondary: "#23262a",
  lime: "#d1fe17",
  limeHover: "#e1fe68",
  pink: "#ff005b",
  white: "#ffffff",
  muted: "#8e9299",
  subtle: "#5c6066",
  border: "rgba(255, 255, 255, 0.08)",
  borderStrong: "rgba(255, 255, 255, 0.16)",
} as const;

export const EASE_EXPO_OUT = Easing.bezier(0.16, 1, 0.3, 1);
export const EASE_STUDIO = Easing.bezier(0.22, 1, 0.36, 1);
export const EASE_IN_OUT = Easing.bezier(0.65, 0, 0.35, 1);

export const VIDEO_FPS = 30;
export const VIDEO_WIDTH = 1920;
export const VIDEO_HEIGHT = 1080;
