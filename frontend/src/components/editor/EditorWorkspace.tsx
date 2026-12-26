"use client";

import { EditorAssetsPanel } from "@/components/editor/EditorAssetsPanel";
import { EditorPreview } from "@/components/editor/EditorPreview";
import { EditorPropertiesPanel } from "@/components/editor/EditorPropertiesPanel";
import { EditorTimeline } from "@/components/editor/EditorTimeline";
import { EditorTopBar } from "@/components/editor/EditorTopBar";
import { useEditorWorkspace } from "@/components/editor/useEditorWorkspace";
import type { MobilePane } from "@/lib/editor/types";
import { cn } from "@/lib/utils";

export function EditorWorkspace() {
  const editor = useEditorWorkspace();
  const { isEn, mobilePane, setMobilePane } = editor;

  return (
    <div className="zy-editor-workspace flex h-full min-h-0 flex-col overflow-hidden bg-[#f4f6f8] text-[#111827]">
      <EditorTopBar editor={editor} />
      <div className="flex gap-1 border-b border-[#e5e7eb] bg-white px-2 py-1 lg:hidden">
        {(["media", "preview", "props"] as MobilePane[]).map((pane) => (
          <button
            key={pane}
            type="button"
            onClick={() => setMobilePane(pane)}
            className={cn("h-7 flex-1 rounded-md text-[11px]", mobilePane === pane ? "bg-[#2563eb] text-white" : "bg-[#f3f4f6] text-[#374151]")}
          >
            {pane === "media" ? (isEn ? "Media" : "Médias") : pane === "preview" ? (isEn ? "Preview" : "Aperçu") : isEn ? "Properties" : "Réglages"}
          </button>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 lg:grid-cols-[240px_minmax(0,1fr)_260px]">
        <EditorAssetsPanel editor={editor} />
        <EditorPreview editor={editor} />
        <EditorPropertiesPanel editor={editor} />
      </div>
      <EditorTimeline editor={editor} />
    </div>
  );
}
