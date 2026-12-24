"use client";

import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";

export function StudioCategoryFrame({
  title,
  badges,
  canvas,
  inspector,
  footer,
}: {
  title: string;
  badges?: string[];
  canvas: ReactNode;
  inspector: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="flex h-full min-h-full flex-col bg-[#0c0d0f]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3 md:px-6">
        <p className="text-sm font-medium text-white">{title}</p>
        {badges?.length ? (
          <div className="flex flex-wrap items-center gap-2">
            {badges.map((badge) => (
              <Badge
                key={badge}
                variant="outline"
                className="rounded-md border-white/10 text-[#828282]"
              >
                {badge}
              </Badge>
            ))}
          </div>
        ) : null}
      </div>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="flex min-h-0 flex-col">{canvas}</section>
        <aside className="overflow-auto border-t border-white/[0.06] p-4 lg:border-t-0 lg:border-l md:p-6">
          {inspector}
        </aside>
      </div>

      {footer}
    </div>
  );
}
