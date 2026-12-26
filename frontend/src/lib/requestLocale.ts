import { cookies, headers } from "next/headers";
import { LOCALE_KEY, resolveLocale, type Locale } from "@/lib/i18n";

export async function readRequestPath() {
  const store = await headers();
  return store.get("x-zyliad-path") ?? "/";
}

export async function readRequestLocale(): Promise<Locale> {
  const path = await readRequestPath();
  const store = await cookies();
  const headerStore = await headers();
  return resolveLocale({
    path,
    cookie: store.get(LOCALE_KEY)?.value ?? null,
    acceptLanguage: headerStore.get("accept-language"),
  });
}
