import { API_URL, api, mediaUrl, resolveApiUrl } from "@/lib/api";
import { createClient } from "@/lib/supabase/client";
import type { MediaAsset } from "@/lib/editor/types";

const blobUrlsByPath = new Map<string, string>();

export async function authToken() {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? "";
}

export async function uploadEditorFile(file: File, kind: string) {
  const body = new FormData();
  body.append("kind", kind);
  body.append("file", file);
  const token = await authToken();
  const response = await fetch(`${API_URL}/v1/editor/uploads`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body,
  });
  if (!response.ok) throw new Error(await response.text());
  return (await response.json()) as { upload_id: string; kind: string; mime: string; filename: string };
}

export async function authorizedBlobUrl(path: string) {
  const token = await authToken();
  const response = await fetch(`${API_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error(await response.text());
  const previous = blobUrlsByPath.get(path);
  if (previous) URL.revokeObjectURL(previous);
  const url = URL.createObjectURL(await response.blob());
  blobUrlsByPath.set(path, url);
  return url;
}

export function revokeAuthorizedBlobUrls() {
  for (const url of blobUrlsByPath.values()) URL.revokeObjectURL(url);
  blobUrlsByPath.clear();
}

export async function assetPlaybackUrl(assetId: string) {
  return mediaUrl(assetId);
}

export async function editorSignedUrl(path: string, filePath: string) {
  const payload = await api<{ url: string | null; file?: boolean }>(path);
  if (payload.url) return resolveApiUrl(payload.url);
  if (payload.file) return authorizedBlobUrl(filePath);
  throw new Error("URL de lecture indisponible");
}

export function mediaDuration(url: string, kind: MediaAsset["kind"]) {
  return new Promise<number>((resolve) => {
    if (kind === "image") {
      resolve(3);
      return;
    }
    const node = document.createElement(kind === "audio" ? "audio" : "video");
    node.preload = "metadata";
    node.src = url;
    node.onloadedmetadata = () => resolve(Number.isFinite(node.duration) ? node.duration : 3);
    node.onerror = () => resolve(3);
  });
}
