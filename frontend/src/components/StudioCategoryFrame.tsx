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
    <div className="flex h-full min-h-full flex-col bg-[#ffffff]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1c1c19]/[0.06] px-4 py-3 md:px-6">
        <p className="text-sm font-medium text-[#1c1c19]">{title}</p>
        {badges?.length ? (
          <div className="flex flex-wrap items-center gap-2">
            {badges.map((badge) => (
              <Badge
                key={badge}
                variant="outline"
                className="rounded-md border-[#1c1c19]/10 text-[#6b6c66]"
              >
                {badge}
              </Badge>
            ))}
          </div>
        ) : null}
      </div>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="flex min-h-0 flex-col">{canvas}</section>
        <aside className="overflow-auto border-t border-[#1c1c19]/[0.06] p-4 lg:border-t-0 lg:border-l md:p-6">
          {inspector}
        </aside>
      </div>

      {footer}
    </div>
  );
}
