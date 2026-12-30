import { LanguageProvider } from "@/components/LanguageProvider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { readRequestLocale } from "@/lib/requestLocale";
import { PublicThemeToggle } from "@/components/PublicThemeToggle";

export async function LocaleShell({ children }: { children: React.ReactNode }) {
  const locale = await readRequestLocale();

  return (
    <LanguageProvider initialLocale={locale}>
      <TooltipProvider>
        {children}
        <PublicThemeToggle />
      </TooltipProvider>
    </LanguageProvider>
  );
}
