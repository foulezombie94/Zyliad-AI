import { Suspense } from "react";
import { WorkspaceProjectRedirect } from "@/components/workspace/WorkspaceProjectRedirect";

export default function WorkspacePage() {
  return (
    <Suspense fallback={<div className="h-full min-h-screen bg-[#141414]" />}>
      <WorkspaceProjectRedirect />
    </Suspense>
  );
}
