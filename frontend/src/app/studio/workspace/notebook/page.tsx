import { Suspense } from "react";
import { WorkspaceProjectRedirect } from "@/components/workspace/WorkspaceProjectRedirect";

export default function WorkspaceNotebookPage() {
  return (
    <Suspense fallback={<div className="min-h-full bg-[#141414]" />}>
      <WorkspaceProjectRedirect section="notebook" />
    </Suspense>
  );
}
