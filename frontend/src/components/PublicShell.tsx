import { Suspense } from "react";
import { TopBar } from "@/components/TopBar";

export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#0f1113]">
      <Suspense fallback={<div className="h-14 border-b border-white/[0.06] bg-[#0f1113]" />}>
        <TopBar />
      </Suspense>
      {children}
    </div>
  );
}
