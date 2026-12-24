import { currentUserId } from "@/lib/sessionUser";

export const VIDEO_PHOTO_PREFIX = "zyliad-video-reference-photo";

export function videoPhotoKey(userId: string) {
  return `${VIDEO_PHOTO_PREFIX}:${userId}`;
}

export async function readVideoPhotoRaw(): Promise<string | null> {
  const userId = await currentUserId();
  if (!userId) return null;
  return window.sessionStorage.getItem(videoPhotoKey(userId));
}

export async function writeVideoPhotoRaw(value: string) {
  const userId = await currentUserId();
  if (!userId) throw new Error("Session requise.");
  window.sessionStorage.setItem(videoPhotoKey(userId), value);
  window.sessionStorage.removeItem(VIDEO_PHOTO_PREFIX);
}

export async function clearVideoPhoto() {
  const userId = await currentUserId();
  if (userId) window.sessionStorage.removeItem(videoPhotoKey(userId));
  window.sessionStorage.removeItem(VIDEO_PHOTO_PREFIX);
}

export function clearAllVideoPhotos() {
  const keys: string[] = [];
  for (let index = 0; index < window.sessionStorage.length; index += 1) {
    const key = window.sessionStorage.key(index);
    if (key === VIDEO_PHOTO_PREFIX || key?.startsWith(`${VIDEO_PHOTO_PREFIX}:`)) keys.push(key);
  }
  for (const key of keys) window.sessionStorage.removeItem(key);
}
