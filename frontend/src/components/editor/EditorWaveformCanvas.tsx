"use client";

import { useEffect, useRef } from "react";
import { drawWaveform } from "@/lib/editor/waveform";

export function EditorWaveformCanvas({ peaks }: { peaks: number[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.width = 160;
      ref.current.height = 18;
      drawWaveform(ref.current, peaks, "#ffffff");
    }
  }, [peaks]);
  return <canvas ref={ref} className="absolute inset-x-1 bottom-0.5 h-3 w-[calc(100%-8px)] opacity-80" />;
}
