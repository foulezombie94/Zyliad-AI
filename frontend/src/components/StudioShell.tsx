"use client";

import { Suspense, useCallback, useState } from "react";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/components/LanguageProvider";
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
  const { t } = useLanguage();
  const isCreate = pathname === "/studio/create" || pathname === "/studio/agent";
  const isWorkspace = pathname.startsWith("/studio/workspace");
  const lockScroll =
    pathname === "/studio/video" ||
    pathname === "/studio/edit" ||
    isCreate ||
    isWorkspace;
  const hideTopBar = pathname === "/studio/edit" || isCreate || isWorkspace;
  const hideSidebar = isCreate || pathname === "/studio/edit" || isWorkspace;
  const hideMobileNav = isCreate || pathname === "/studio/edit" || isWorkspace;
  const [liveCredits, setLiveCredits] = useState<number | undefined>(credits);
  const handleCredits = useCallback((value: number) => {
    setLiveCredits(value);
  }, []);

  return (
    <div className="flex h-screen overflow-hidden bg-[#0f1113] supports-[height:100dvh]:h-[100dvh] lg:h-screen">
      <a
        href="#studio-main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-[#d1fe17] focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-[#1a1a1a]"
      >
        {t.skipToContent}
      </a>
      {hideSidebar ? null : (
        <Suspense fallback={<div className="hidden w-[288px] shrink-0 border-r border-[#ecede8] bg-[#f8f9f4] lg:block" />}>
          <ZyliadSidebar credits={liveCredits} onCredits={handleCredits} />
        </Suspense>
      )}
      <div className="flex min-w-0 flex-1 flex-col pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] lg:pl-0 lg:pr-0">
        {hideTopBar ? null : (
          <Suspense fallback={<div className="h-11 border-b border-white/[0.06] bg-[#0f1113]" />}>
            <StudioTopBar />
          </Suspense>
        )}
        <main
          id="studio-main"
          tabIndex={-1}
          key={pathname}
          className={`hf-fade min-h-0 flex-1 ${hideMobileNav ? "pb-0" : "pb-[calc(4.75rem+env(safe-area-inset-bottom))] [@media(max-height:460px)]:pb-[calc(3.25rem+env(safe-area-inset-bottom))] lg:pb-0"} ${lockScroll ? "overflow-hidden" : "overflow-auto"}`}
        >
          {children}
        </main>
      </div>
      {hideMobileNav ? null : (
        <Suspense fallback={null}>
          <MobileStudioNav credits={liveCredits} />
        </Suspense>
      )}
    </div>
  );
}
