import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono, Lora } from "next/font/google";
import { LanguageProvider } from "@/components/LanguageProvider";
import { ThemeProvider } from "@/components/ThemeProvider";
import { LocaleShell } from "@/components/LocaleShell";
import { TooltipProvider } from "@/components/ui/tooltip";
import { readRequestLocale } from "@/lib/requestLocale";
import "./globals.css";

const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const lora = Lora({
  variable: "--font-lora",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0f1113",
};

export const instant = false;

export const metadata: Metadata = {
  metadataBase: process.env.NEXT_PUBLIC_SITE_URL
    ? new URL(process.env.NEXT_PUBLIC_SITE_URL)
    : new URL("http://localhost:3000"),
  title: {
    default: "Créez des vidéos IA pour TikTok, Reels et Shorts | Zyliad",
    template: "%s · Zyliad AI",
  },
  description:
    "Zyliad est un studio de création vidéo IA qui transforme une idée ou un prompt en vidéo complète : scénario, personnages, scènes, montage et sous-titres, réunis au même endroit.",
  applicationName: "Zyliad AI",
  authors: [{ name: "Zyliad AI" }],
  creator: "Zyliad AI",
  publisher: "Zyliad AI",
  category: "technology",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await readRequestLocale();

  return (
    <html
      lang={locale}
      suppressHydrationWarning
      data-theme="dark"
      className={`dark h-full antialiased ${geist.variable} ${geistMono.variable} ${lora.variable}`}
    >
      <body className="min-h-full flex flex-col bg-background font-sans text-foreground">
        <ThemeProvider>
          <Suspense
            fallback={
              <LanguageProvider initialLocale={locale}>
                <TooltipProvider>
                  <div className="min-h-full" />
                </TooltipProvider>
              </LanguageProvider>
            }
          >
            <LocaleShell>{children}</LocaleShell>
          </Suspense>
        </ThemeProvider>
      </body>
    </html>
  );
}
