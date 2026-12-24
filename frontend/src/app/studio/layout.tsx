import { Suspense } from "react";
import { StudioShell } from "@/components/StudioShell";

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="h-screen bg-[#0f1113]" />}>
      <StudioShell>{children}</StudioShell>
    </Suspense>
  );
}
