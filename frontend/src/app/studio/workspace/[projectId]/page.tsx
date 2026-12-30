import { Suspense } from "react";
import { WorkspaceOverview } from "@/components/workspace/WorkspaceOverview";

export default function WorkspaceProjectPage() {
  return (
    <Suspense fallback={<div className="h-full min-h-screen bg-[#141414]" />}>
      <WorkspaceOverview />
    </Suspense>
  );
}
