import { Suspense } from "react";
import type { Metadata } from "next";
import { StudioShell } from "@/components/StudioShell";

export const metadata: Metadata = {
  title: "Studio",
  robots: { index: false, follow: false, nocache: true },
};

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="h-screen bg-[#0f1113]" />}>
      <StudioShell>{children}</StudioShell>
    </Suspense>
  );
}
