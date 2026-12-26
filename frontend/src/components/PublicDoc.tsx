import Link from "next/link";
import { ZyliadWordmark } from "@/components/ZyliadWordmark";

export function PublicDoc({
  title,
  lead,
  children,
}: {
  title: string;
  lead: string;
  children: React.ReactNode;
}) {
  return (
    <div className="zy-landing">
      <header className="zy-landing-header">
        <div className="zy-landing-header-inner">
          <Link href="/" className="zy-landing-brand" aria-label="Zyliad">
            <ZyliadWordmark />
          </Link>
          <div className="zy-landing-header-actions">
            <Link href="/login" className="zy-landing-header-login">
              Connexion
            </Link>
          </div>
        </div>
      </header>
      <main className="zy-landing-section">
        <article className="zy-public-doc">
          <h1>{title}</h1>
          <p>{lead}</p>
          {children}
        </article>
      </main>
      <footer className="zy-landing-footer">
        <p className="zy-landing-footer-rights">
          <Link href="/">Accueil</Link>
          {" · "}
          <Link href="/about">À propos</Link>
          {" · "}
          <Link href="/privacy">Confidentialité</Link>
          {" · "}
          <Link href="/terms">Conditions</Link>
          {" · "}
          <Link href="/contact">Contact</Link>
        </p>
      </footer>
    </div>
  );
}
