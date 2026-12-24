import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { LanguageProvider } from "@/components/LanguageProvider";
import { LocaleShell } from "@/components/LocaleShell";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0f1113",
};

export const metadata: Metadata = {
  title: "Zyliad AI — Studio vidéo",
  description:
    "Créez des films IA à partir d'un prompt, dans un studio créatif multi-modèles.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      suppressHydrationWarning
      className={`dark h-full antialiased ${geist.variable} ${geistMono.variable}`}
    >
      <body className="min-h-full flex flex-col bg-background font-sans text-foreground">
        <Suspense
          fallback={
            <LanguageProvider initialLocale="fr">
              <TooltipProvider>{children}</TooltipProvider>
            </LanguageProvider>
          }
        >
          <LocaleShell>{children}</LocaleShell>
        </Suspense>
      </body>
    </html>
  );
}
