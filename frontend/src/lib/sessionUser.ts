import { createClient } from "@/lib/supabase/client";

type SessionClaims = {
  sub?: string;
  is_anonymous?: boolean;
};

export async function currentUserId(): Promise<string | null> {
  const supabase = createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims as SessionClaims | undefined;
  if (!claims || claims.is_anonymous === true) return null;
  return typeof claims.sub === "string" && claims.sub ? claims.sub : null;
}
