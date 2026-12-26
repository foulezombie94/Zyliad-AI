"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ZyliadWordmark } from "@/components/ZyliadWordmark";

/**
 * Pixel-art header for the public auth pages (Connexion / Inscription).
 * Ruled full-height cells like the landing header, with a blue pixel CTA
 * pointing to the other auth page.
 */
export function TopBar() {
  const pathname = usePathname();
  const isSignup = pathname?.startsWith("/signup");
  const switchHref = isSignup ? "/login" : "/signup";
  const switchLabel = isSignup ? "Se connecter" : "Créer un compte";

  return (
    <header className="zy-auth-header">
      <Link
        href="/"
        className="zy-auth-brand"
        aria-label="Zyliad — retour à l’accueil"
      >
        <ZyliadWordmark />
      </Link>
      <div className="zy-auth-header-actions">
        <Link href="/" className="zy-auth-home">
          Accueil
        </Link>
        <div className="zy-auth-switch-cell">
          <Link href={switchHref} className="zy-auth-switch">
            {switchLabel}
          </Link>
        </div>
      </div>
    </header>
  );
}
