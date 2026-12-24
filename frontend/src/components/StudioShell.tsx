"use client";

import { Suspense, useCallback, useState } from "react";
import { usePathname } from "next/navigation";
import { MobileStudioNav } from "@/components/MobileStudioNav";
import { ZyliadSidebar } from "@/components/ZyliadSidebar";
import { StudioTopBar } from "@/components/StudioTopBar";

export function StudioShell({
  children,
  credits,
}: {
  children: React.ReactNode;
  credits?: number;
}) {
  const pathname = usePathname();
  const lockScroll = pathname === "/studio/video" || pathname === "/studio/edit";
  const [liveCredits, setLiveCredits] = useState<number | undefined>(credits);
  const handleCredits = useCallback((value: number) => {
    setLiveCredits(value);
  }, []);

  return (
    <div className="flex h-screen overflow-hidden bg-[#0f1113] supports-[height:100dvh]:h-[100dvh] lg:h-screen">
      <Suspense fallback={<div className="hidden w-[240px] bg-[#131416] lg:block" />}>
        <ZyliadSidebar credits={liveCredits} onCredits={handleCredits} />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] lg:pl-0 lg:pr-0">
        <Suspense fallback={<div className="h-11 border-b border-white/[0.06] bg-[#0f1113]" />}>
          <StudioTopBar credits={liveCredits} />
        </Suspense>
        <main className={`min-h-0 flex-1 pb-[calc(4.75rem+env(safe-area-inset-bottom))] [@media(max-height:460px)]:pb-[calc(3.25rem+env(safe-area-inset-bottom))] lg:pb-0 ${lockScroll ? "overflow-hidden" : "overflow-auto"}`}>
          {children}
        </main>
      </div>
      <Suspense fallback={null}>
        <MobileStudioNav credits={liveCredits} />
      </Suspense>
    </div>
  );
}
