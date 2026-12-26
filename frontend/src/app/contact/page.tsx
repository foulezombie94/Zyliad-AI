import type { Metadata } from "next";
import Link from "next/link";
import { PublicDoc } from "@/components/PublicDoc";

export const metadata: Metadata = {
  title: "Contact",
  description:
    "Contacter Zyliad depuis un compte studio. Aucun e-mail public n’est publié dans le produit.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return (
    <PublicDoc
      title="Contact"
      lead="Le dépôt ne contient pas d’e-mail, de téléphone ou d’adresse publique vérifiés."
    >
      <h2>Depuis le studio</h2>
      <p>
        Créez un compte ou connectez-vous, puis ouvrez le studio. Ask peut
        répondre aux questions sur les crédits, les projets et la production.
      </p>
      <p>
        <Link href="/signup">Créer un compte</Link>
        {" · "}
        <Link href="/login">Connexion</Link>
      </p>
    </PublicDoc>
  );
}
