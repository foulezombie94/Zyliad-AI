"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { LandingPixelIcon } from "@/components/landing/LandingPixelIcon";
import { landingCopy } from "@/components/landing/landingCopy";
import { ZyliadWordmark } from "@/components/ZyliadWordmark";

export function LandingHeader() {
  const { locale } = useLanguage();
  const copy = landingCopy[locale];
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }

    function onPointer(event: PointerEvent) {
      if (!headerRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }

    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [menuOpen]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 72rem)");
    function onChange() {
      if (media.matches) setMenuOpen(false);
    }
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <header className="zy-landing-header" ref={headerRef}>
      <div className="zy-landing-header-inner">
        <Link
          href={locale === "en" ? "/en" : "/"}
          className="zy-landing-brand"
          aria-current="page"
          aria-label="Zyliad"
        >
          <ZyliadWordmark />
        </Link>

        <nav className="zy-landing-nav" aria-label={copy.navLabel}>
          <ul className="zy-landing-nav-list">
            {copy.modules.map((item) => (
              <li key={item.id}>
                <a href={`${locale === "en" ? "/en" : "/"}#${item.id}`}>{item.title}</a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="zy-landing-header-actions">
          <Link href="/login" className="zy-landing-header-login">
            {copy.login}
          </Link>

          <button
            type="button"
            className="zy-landing-menu-button"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            aria-label={menuOpen ? copy.closeMenu : copy.menu}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <LandingPixelIcon
              name={menuOpen ? "close" : "menu"}
              className="zy-landing-menu-icon"
            />
          </button>
        </div>
      </div>

      <div id={menuId} className="zy-landing-mobile-menu" hidden={!menuOpen}>
        <nav aria-label={copy.navLabel}>
          <ul>
            {copy.modules.map((item) => (
              <li key={item.id}>
                <a
                  href={`${locale === "en" ? "/en" : "/"}#${item.id}`}
                  onClick={closeMenu}
                >
                  {item.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="zy-landing-mobile-menu-actions">
          <Link href="/login" onClick={closeMenu}>
            {copy.login}
          </Link>
          <Link href="/studio" onClick={closeMenu}>
            {copy.openStudio}
          </Link>
          <Link href="/signup" className="zy-landing-header-cta" onClick={closeMenu}>
            {copy.signup}
          </Link>
        </div>
      </div>
    </header>
  );
}
