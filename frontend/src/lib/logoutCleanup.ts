import { clearAllEditorDrafts } from "@/lib/editor/document";
import { clearAllCustomMusic } from "@/lib/musicStore";
import { createClient } from "@/lib/supabase/client";
import { clearAllVideoPhotos } from "@/lib/videoPhoto";

export async function clearUserLocalMedia() {
  if (typeof window === "undefined") return;
  clearAllEditorDrafts();
  clearAllVideoPhotos();
  await clearAllCustomMusic().catch(() => undefined);
}

export async function signOutAndClear() {
  await clearUserLocalMedia();
  const supabase = createClient();
  await supabase.auth.signOut();
  await clearUserLocalMedia();
}
