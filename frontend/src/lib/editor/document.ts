import type { EditorDoc } from "@/lib/editor/types";

export function cloneDoc(doc: EditorDoc): EditorDoc {
  return JSON.parse(JSON.stringify(doc)) as EditorDoc;
}

export function persistableDoc(doc: EditorDoc): EditorDoc {
  return {
    ...doc,
    assets: doc.assets.map((asset) => ({
      ...asset,
      url: asset.url.startsWith("blob:") ? "" : asset.url,
    })),
  };
}

export function storageKey(generationId: string | null) {
  return `zyliad-editor:${generationId ?? "blank"}`;
}
