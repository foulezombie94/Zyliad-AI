"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

export function NotFoundStage({
  homeHref,
  message,
  backLabel,
}: {
  homeHref: string;
  message: string;
  backLabel: string;
}) {
  const rootRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let rect = root.getBoundingClientRect();
    let targetX = rect.width / 2;
    let targetY = rect.height / 2;
    let x = targetX;
    let y = targetY;
    let frame = 0;

    const write = () => {
      root.style.setProperty("--zy-404-x", `${x}px`);
      root.style.setProperty("--zy-404-y", `${y}px`);
    };

    const tick = () => {
      const ease = reduced.matches ? 1 : 0.18;
      x += (targetX - x) * ease;
      y += (targetY - y) * ease;
      write();
      if (Math.hypot(targetX - x, targetY - y) > 0.2) {
        frame = requestAnimationFrame(tick);
      } else {
        frame = 0;
      }
    };

    const start = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };

    const refresh = () => {
      rect = root.getBoundingClientRect();
    };

    const onPointer = (event: PointerEvent) => {
      refresh();
      targetX = event.clientX - rect.left;
      targetY = event.clientY - rect.top;
      root.dataset.spot = "on";
      if (reduced.matches) {
        x = targetX;
        y = targetY;
        write();
        return;
      }
      start();
    };

    const onLeave = () => {
      root.dataset.spot = "off";
      targetX = rect.width / 2;
      targetY = rect.height / 2;
      start();
    };

    write();
    const observer = new ResizeObserver(refresh);
    observer.observe(root);
    root.addEventListener("pointermove", onPointer, { passive: true });
    root.addEventListener("pointerdown", onPointer, { passive: true });
    root.addEventListener("pointerleave", onLeave);
    window.addEventListener("resize", refresh);

    return () => {
      if (frame) cancelAnimationFrame(frame);
      observer.disconnect();
      root.removeEventListener("pointermove", onPointer);
      root.removeEventListener("pointerdown", onPointer);
      root.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", refresh);
    };
  }, []);

  return (
    <main ref={rootRef} className="zy-404" data-spot="off">
      <div className="zy-404-grid" aria-hidden="true" />
      <div className="zy-404-grid zy-404-grid-spot" aria-hidden="true" />
      <div className="zy-404-copy">
        <h1 className="zy-404-code">
          <span className="zy-404-sr">404</span>
          <svg viewBox="0 0 420 160" aria-hidden="true">
            <path d="M78 18h28v78h22v28h-22v22H78v-22H18v-28l60-78Zm0 42-32 36h32V60Z" />
            <path d="M168 28h84c22 0 36 16 36 36v32c0 20-14 36-36 36h-84c-22 0-36-16-36-36V64c0-20 14-36 36-36Zm8 28c-8 0-12 6-12 14v20c0 8 4 14 12 14h68c8 0 12-6 12-14V70c0-8-4-14-12-14h-68Z" />
            <rect x="198" y="70" width="24" height="20" rx="2" />
            <path d="M370 18h28v78h22v28h-22v22h-28v-22h-60v-28l60-78Zm0 42-32 36h32V60Z" />
          </svg>
        </h1>
        <p>{message}</p>
        <Link href={homeHref} className="zy-404-back">
          <span aria-hidden="true">←</span>
          {backLabel}
        </Link>
      </div>
    </main>
  );
}
