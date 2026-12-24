import { currentUserId } from "@/lib/sessionUser";

const DB_NAME = "zyliad-video";
const STORE = "music";
const LEGACY_KEY = "custom";

export type StoredMusic = {
  blob: Blob;
  mime: string;
  name: string;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB"));
  });
}

function mimeFromName(name: string) {
  const lower = name.toLowerCase();
  if (lower.endsWith(".wav")) return "audio/wav";
  if (lower.endsWith(".m4a")) return "audio/mp4";
  if (lower.endsWith(".aac")) return "audio/aac";
  if (lower.endsWith(".ogg")) return "audio/ogg";
  return "audio/mpeg";
}

async function musicKey() {
  const userId = await currentUserId();
  if (!userId) throw new Error("Session requise.");
  return userId;
}

export async function saveCustomMusic(file: File) {
  const key = await musicKey();
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(
      { blob: file, mime: file.type || mimeFromName(file.name), name: file.name },
      key,
    );
    tx.objectStore(STORE).delete(LEGACY_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Impossible d'enregistrer la musique."));
  });
  db.close();
}

export async function readCustomMusic(): Promise<StoredMusic | null> {
  const userId = await currentUserId();
  if (!userId) return null;
  const db = await openDb();
  const value = await new Promise<StoredMusic | null>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).get(userId);
    request.onsuccess = () => resolve((request.result as StoredMusic | undefined) ?? null);
    request.onerror = () => reject(request.error ?? new Error("Impossible de lire la musique."));
  });
  db.close();
  return value;
}

export async function clearCustomMusic() {
  const userId = await currentUserId();
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    if (userId) tx.objectStore(STORE).delete(userId);
    tx.objectStore(STORE).delete(LEGACY_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Impossible d'effacer la musique."));
  });
  db.close();
}

export async function clearAllCustomMusic() {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Impossible d'effacer la musique."));
  });
  db.close();
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Impossible de lire la musique."));
    reader.readAsDataURL(blob);
  });
}
