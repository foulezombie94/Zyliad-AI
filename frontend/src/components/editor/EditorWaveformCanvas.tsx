"use client";

import { useEffect, useRef } from "react";
import { drawWaveform } from "@/lib/editor/waveform";

/** Draws the audio waveform at the real pixel width of its clip so zooming stays legible. */
export function EditorWaveformCanvas({
  peaks,
  color = "rgba(232, 237, 244, 0.6)",
}: {
  peaks: number[];
  color?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const render = () => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const width = Math.max(24, Math.round(canvas.clientWidth * ratio));
      const height = Math.max(10, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      drawWaveform(canvas, peaks, color);
    };
    render();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [peaks, color]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-1 bottom-0.5 h-[52%] w-[calc(100%-8px)]"
    />
  );
}
