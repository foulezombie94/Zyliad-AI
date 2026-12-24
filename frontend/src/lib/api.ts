import { createClient } from "@/lib/supabase/client";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";

async function authHeader(): Promise<HeadersInit> {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const auth = await authHeader();
  Object.entries(auth).forEach(([key, value]) => headers.set(key, value));
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers,
  });

  if (!response.ok) {
    const text = await response.text();
    const error = new Error(text || `Erreur API ${response.status}`) as Error & { status: number };
    error.status = response.status;
    throw error;
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export function resolveApiUrl(url: string) {
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_URL}${url.startsWith("/") ? url : `/${url}`}`;
}

const blobUrlsByPath = new Map<string, string>();

export async function authorizedBlobUrl(path: string) {
  const headers = new Headers(await authHeader());
  const response = await fetch(`${API_URL}${path}`, { headers });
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

export async function mediaUrl(assetId: string, _width?: number) {
  return authorizedBlobUrl(`/v1/assets/${encodeURIComponent(assetId)}/file`);
}

export { API_URL };
