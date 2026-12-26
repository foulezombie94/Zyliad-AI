import type { Metadata } from "next";
import { PublicDoc } from "@/components/PublicDoc";

export const metadata: Metadata = {
  title: "À propos",
  description:
    "Zyliad est un studio IA pour passer d’un prompt à une vidéo courte : scripts, images, personnages, montage et sous-titres.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <PublicDoc
      title="À propos de Zyliad"
      lead="Zyliad est un studio vidéo IA. Un prompt sert à produire un film court, puis à le monter."
    >
      <h2>Qui</h2>
      <p>
        Le produit public s’appelle Zyliad. Le nom d’organisation utilisé dans
        l’interface est Zyliad AI. Cette page ne publie pas d’adresse, de
        téléphone ou de profils sociaux, faute de faits vérifiés dans le
        produit.
      </p>
      <h2>Comment</h2>
      <p>
        Le studio couvre six modules : création vidéo, séries, production,
        éditeur, personnages et bibliothèque de contenu. Une génération réserve
        24 crédits. L’inscription en offre 120. Les vidéos sont générées par
        IA. Les sélecteurs de modèles de l’interface ne sont pas tous branchés
        sur les fournisseurs d’exécution.
      </p>
      <h2>Pourquoi</h2>
      <p>
        Zyliad sert à préparer une vidéo courte à partir d’un brief, puis à
        l’exporter en 9:16, 16:9, 1:1 ou 4:5. La publication sur TikTok, Reels
        ou Shorts se fait ensuite hors du studio.
      </p>
    </PublicDoc>
  );
}
