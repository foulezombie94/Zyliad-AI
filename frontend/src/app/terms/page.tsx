import type { Metadata } from "next";
import { PublicDoc } from "@/components/PublicDoc";

export const metadata: Metadata = {
  title: "Conditions",
  description:
    "Conditions d’usage du studio Zyliad : compte, crédits et contenus générés.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <PublicDoc
      title="Conditions d’utilisation"
      lead="Ces conditions décrivent le fonctionnement actuel du produit, sans offre d’achat en ligne."
    >
      <h2>Compte</h2>
      <p>
        Un compte est nécessaire pour ouvrir le studio. L’inscription crée un
        espace personnel et attribue 120 crédits.
      </p>
      <h2>Crédits</h2>
      <p>
        Une génération de projet ou d’épisode réserve 24 crédits. Aucun
        parcours d’achat n’est ouvert dans cette version.
      </p>
      <h2>Contenus</h2>
      <p>
        Les films sont générés par IA à partir du prompt et des réglages du
        studio. Vous restez responsable de l’usage et de la publication des
        fichiers exportés.
      </p>
    </PublicDoc>
  );
}
