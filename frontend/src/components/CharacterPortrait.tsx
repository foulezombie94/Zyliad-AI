"use client";

import { useEffect, useState } from "react";
import { mediaUrl } from "@/lib/api";
import { cn } from "@/lib/utils";

export function CharacterPortrait({
  assetId,
  name,
  className,
}: {
  assetId?: string | null;
  name: string;
  className?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!assetId) {
      setSrc(null);
      return;
    }
    mediaUrl(assetId, 720)
      .then((url) => {
        if (active) setSrc(url);
      })
      .catch(() => {
        if (active) setSrc(null);
      });
    return () => {
      active = false;
    };
  }, [assetId]);

  if (!src) {
    return (
      <div className={cn("flex h-full w-full items-center justify-center bg-[#101114] text-2xl font-medium text-white", className)}>
        {name.slice(0, 1).toUpperCase()}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      decoding="async"
      loading="lazy"
      onError={() => setSrc(null)}
      className={cn("h-full w-full object-cover", className)}
    />
  );
}
