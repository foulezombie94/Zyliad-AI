import { Suspense } from "react";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<div className="h-[100dvh] bg-[#141414]" />}>
      <WorkspaceShell>{children}</WorkspaceShell>
    </Suspense>
  );
}
