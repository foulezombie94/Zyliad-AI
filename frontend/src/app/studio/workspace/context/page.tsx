import { Suspense } from "react";
import { WorkspaceProjectRedirect } from "@/components/workspace/WorkspaceProjectRedirect";

export default function WorkspaceContextPage() {
  return (
    <Suspense fallback={<div className="min-h-full bg-[#141414]" />}>
      <WorkspaceProjectRedirect section="context" />
    </Suspense>
  );
}
