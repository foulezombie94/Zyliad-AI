import type { Metadata } from "next";
import { NotFoundStage } from "@/components/NotFoundStage";
import { readRequestLocale } from "@/lib/requestLocale";

export const metadata: Metadata = {
  title: "Page introuvable",
  description: "Cette adresse n’existe pas sur Zyliad.",
  robots: { index: false, follow: true },
};

export default async function NotFound() {
  const locale = await readRequestLocale();
  const english = locale === "en";

  return (
    <NotFoundStage
      homeHref={english ? "/en" : "/"}
      message={
        english
          ? "Oops! We can't seem to find that page."
          : "Oups ! Cette page est introuvable."
      }
      backLabel={english ? "Back to home page" : "Retour à l’accueil"}
    />
  );
}
