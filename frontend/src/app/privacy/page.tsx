import type { Metadata } from "next";
import { PublicDoc } from "@/components/PublicDoc";

export const metadata: Metadata = {
  title: "Confidentialité",
  description:
    "Comment Zyliad traite le compte, la langue et les médias générés.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <PublicDoc
      title="Confidentialité"
      lead="Cette page décrit uniquement les traitements visibles dans le produit actuel."
    >
      <h2>Compte</h2>
      <p>
        La connexion et l’inscription utilisent un e-mail et un mot de passe
        via Supabase Auth. Le studio, les projets et les crédits sont liés à
        ce compte.
      </p>
      <h2>Langue</h2>
      <p>
        Le choix français ou anglais est enregistré dans le cookie et le
        stockage local `zyliad-locale`.
      </p>
      <h2>Médias</h2>
      <p>
        Les médias de génération sont stockés sur disque local. Les médias de
        l’éditeur peuvent être stockés dans le bucket Supabase `editor`, ou
        sur disque si ce stockage n’est pas disponible.
      </p>
      <h2>Pages publiques</h2>
      <p>
        L’accueil, l’inscription et ces pages d’information sont accessibles
        sans compte. Le studio exige une session.
      </p>
    </PublicDoc>
  );
}
