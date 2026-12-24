import { cookies } from "next/headers";
import { LanguageProvider } from "@/components/LanguageProvider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { isLocale, LOCALE_KEY, type Locale } from "@/lib/i18n";

export async function LocaleShell({ children }: { children: React.ReactNode }) {
  const store = await cookies();
  const raw = store.get(LOCALE_KEY)?.value ?? null;
  const locale: Locale = isLocale(raw) ? raw : "fr";

  return (
    <LanguageProvider initialLocale={locale}>
      <TooltipProvider>{children}</TooltipProvider>
    </LanguageProvider>
  );
}
