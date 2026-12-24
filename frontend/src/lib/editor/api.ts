import { API_URL, api, authorizedBlobUrl, mediaUrl, resolveApiUrl, revokeAuthorizedBlobUrls } from "@/lib/api";
import { createClient } from "@/lib/supabase/client";
import type { MediaAsset } from "@/lib/editor/types";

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

export { authorizedBlobUrl, revokeAuthorizedBlobUrls };

export function editorUploadPaths(uploadId: string) {
  const id = encodeURIComponent(uploadId);
  return {
    url: `/v1/editor/uploads/${id}/url`,
    file: `/v1/editor/uploads/${id}/file`,
  };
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
