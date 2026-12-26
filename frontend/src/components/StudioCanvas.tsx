"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type WheelEvent as ReactWheelEvent } from "react";
import { Minus, Plus } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { Button } from "@/components/ui/button";

function clampZoom(value: number) {
  return Math.min(1.6, Math.max(0.5, Number(value.toFixed(2))));
}

function isInteractiveTarget(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    Boolean(target.closest("button, a, input, textarea, select, [data-canvas-ui]"))
  );
}

export function StudioCanvas({
  label,
  meta,
  children,
}: {
  label: string;
  meta?: string;
  children: ReactNode;
}) {
  const { t } = useLanguage();
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  function onCanvasWheel(event: ReactWheelEvent<HTMLDivElement>) {
    event.preventDefault();
    setZoom((current) => clampZoom(current + (event.deltaY > 0 ? -0.08 : 0.08)));
  }

  function onCanvasPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || isInteractiveTarget(event.target)) return;
    dragRef.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onCanvasPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return;
    setPan({
      x: dragRef.current.panX + (event.clientX - dragRef.current.x),
      y: dragRef.current.panY + (event.clientY - dragRef.current.y),
    });
  }

  function onCanvasPointerUp() {
    dragRef.current = null;
  }

  return (
    <div className="relative min-h-0 flex-1 overflow-hidden bg-[#ffffff]">
      <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-3 border-b border-[#1c1c19]/[0.06] bg-[#ffffff]/90 px-3 py-2 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2 text-[11px] text-[#6b6c66]">
          <span>{t.videoCanvasSafe}</span>
          <span>·</span>
          <span>{label}</span>
          {meta ? (
            <>
              <span>·</span>
              <span className="truncate">{meta}</span>
            </>
          ) : null}
          <span>·</span>
          <span>{Math.round(zoom * 100)}%</span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t.videoCanvasZoom}
            onClick={() => setZoom((current) => clampZoom(current - 0.1))}
          >
            <Minus size={14} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t.videoCanvasZoom}
            onClick={() => setZoom((current) => clampZoom(current + 0.1))}
          >
            <Plus size={14} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
          >
            {t.videoCanvasFit}
          </Button>
        </div>
      </div>

      <div
        className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
        onWheel={onCanvasWheel}
        onPointerDown={onCanvasPointerDown}
        onPointerMove={onCanvasPointerMove}
        onPointerUp={onCanvasPointerUp}
        onPointerCancel={onCanvasPointerUp}
        style={{
          backgroundColor: "var(--zy-canvas-bg)",
          backgroundImage: "radial-gradient(var(--zy-canvas-dot) 1px, transparent 1px)",
          backgroundSize: `${18 * zoom}px ${18 * zoom}px`,
          backgroundPosition: `${pan.x}px ${pan.y}px`,
        }}
      >
        <div
          className="absolute left-1/2 top-1/2"
          style={{
            transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) scale(${zoom})`,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
