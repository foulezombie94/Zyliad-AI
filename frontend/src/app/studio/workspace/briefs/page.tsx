import { Suspense } from "react";
import { WorkspaceProjectRedirect } from "@/components/workspace/WorkspaceProjectRedirect";

export default function WorkspaceBriefsPage() {
  return (
    <Suspense fallback={<div className="min-h-full bg-[#141414]" />}>
      <WorkspaceProjectRedirect section="briefs" />
    </Suspense>
  );
}
