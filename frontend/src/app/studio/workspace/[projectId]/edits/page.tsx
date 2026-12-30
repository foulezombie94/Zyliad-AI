"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AudioWorkspace } from "@/components/workspace/AudioWorkspace";
import { ColorWorkspace } from "@/components/workspace/ColorWorkspace";
import { EditsPanel } from "@/components/workspace/EditsPanel";
import { PreviewWorkspace } from "@/components/workspace/PreviewWorkspace";

function EditsCanvas() {
  const search = useSearchParams();
  const view = search.get("view");
  if (view === "audio") return <AudioWorkspace />;
  if (view === "color") return <ColorWorkspace />;
  if (view === "preview") return <PreviewWorkspace />;
  return <EditsPanel />;
}

export default function WorkspaceProjectEditsPage() {
  return (
    <Suspense fallback={<div className="min-h-full bg-[#141414]" />}>
      <EditsCanvas />
    </Suspense>
  );
}
