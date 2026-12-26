"use client";

import Link from "next/link";
import { useLanguage } from "@/components/LanguageProvider";
import { landingCopy } from "@/components/landing/landingCopy";
import { ZyliadWordmark } from "@/components/ZyliadWordmark";

export function LandingFooter() {
  const { locale } = useLanguage();
  const copy = landingCopy[locale];
  const home = locale === "en" ? "/en" : "/";

  return (
    <footer className="zy-landing-footer">
      <div className="zy-landing-footer-brand">
        <ZyliadWordmark />
        <span className="sr-only">Zyliad</span>
      </div>
      <div className="zy-landing-footer-cols">
        <div>
          <h2>{copy.footerProduct}</h2>
          <ul>
            {copy.modules.map((item) => (
              <li key={item.id}>
                <a href={`${home}#${item.id}`}>{item.title}</a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2>{copy.footerAccount}</h2>
          <ul>
            <li>
              <Link href="/login">{copy.login}</Link>
            </li>
            <li>
              <Link href="/signup">{copy.signup}</Link>
            </li>
            <li>
              <Link href="/studio">{copy.openStudio}</Link>
            </li>
          </ul>
        </div>
        <div>
          <h2>{copy.footerLegal}</h2>
          <ul>
            <li>
              <Link href="/about">{copy.footerAbout}</Link>
            </li>
            <li>
              <Link href="/privacy">{copy.footerPrivacy}</Link>
            </li>
            <li>
              <Link href="/terms">{copy.footerTerms}</Link>
            </li>
            <li>
              <Link href="/contact">{copy.footerContact}</Link>
            </li>
          </ul>
        </div>
      </div>
      <p className="zy-landing-footer-rights">
        {copy.footerRights} © 2026
      </p>
    </footer>
  );
}
