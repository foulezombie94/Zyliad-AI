"use client";

import Link from "next/link";
import { useLanguage } from "@/components/LanguageProvider";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingPixelIcon } from "@/components/landing/LandingPixelIcon";
import { landingCopy } from "@/components/landing/landingCopy";

export function LandingPage() {
  const { locale } = useLanguage();
  const copy = landingCopy[locale];

  return (
    <div className="zy-landing">
      <LandingHeader />
      <main>
        <section className="zy-landing-hero">
          <div className="zy-landing-hero-copy">
            <h1>
              {copy.heroTitle}
              <span className="zy-landing-hero-accent">{copy.heroTitleAccent}</span>
            </h1>
            <p className="zy-landing-hero-lead">
              {copy.heroLead}
              {copy.heroLeadStrong ? <strong>{copy.heroLeadStrong}</strong> : null}
            </p>
            <div className="zy-landing-hero-actions">
              <Link href="/signup" className="zy-landing-btn zy-landing-btn-hero">
                {copy.heroPrimary}
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </section>

        <section className="zy-landing-section" id="modules">
          <div className="zy-landing-section-head">
            <h2>{copy.modulesTitle}</h2>
            <p>{copy.modulesLead}</p>
          </div>
          <ul className="zy-landing-modules">
            {copy.modules.map((item) => (
              <li key={item.id}>
                <a href={`#${item.id}`}>
                  <LandingPixelIcon name={item.icon} className="zy-landing-module-icon" />
                  <strong>{item.title}</strong>
                  <span>{item.body}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section className="zy-landing-section">
          <div className="zy-landing-section-head">
            <h2>{copy.productsTitle}</h2>
            <p>{copy.productsLead}</p>
          </div>
          <div className="zy-landing-products">
            {copy.products.map((item) => (
              <article
                key={item.id}
                id={item.id}
                className={`zy-landing-product zy-landing-product-${item.tone}`}
              >
                <div className="zy-landing-product-copy">
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                  <Link href="/signup" className="zy-landing-btn zy-landing-btn-ghost">
                    {copy.discover}
                  </Link>
                  <ul className="zy-landing-tags">
                    {item.tags.map((tag) => (
                      <li key={tag}>{tag}</li>
                    ))}
                  </ul>
                </div>
                <div className="zy-landing-product-art" aria-hidden="true">
                  <LandingPixelIcon name={item.icon} />
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="zy-landing-section">
          <div className="zy-landing-section-head">
            <h2>{copy.workflowTitle}</h2>
            <p>{copy.workflowLead}</p>
          </div>
          <ul className="zy-landing-workflow">
            {copy.workflow.map((item) => (
              <li key={item.title}>
                <LandingPixelIcon name={item.icon} className="zy-landing-module-icon" />
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="zy-landing-studio">
          <div className="zy-landing-section-head">
            <h2>{copy.studioTitle}</h2>
            <p>{copy.studioLead}</p>
          </div>
          <ul className="zy-landing-studio-modes">
            {copy.studioModes.map((item) => (
              <li key={item.title}>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="zy-landing-section" id="faq">
          <div className="zy-landing-section-head">
            <h2>{copy.faqTitle}</h2>
            <p>{copy.faqLead}</p>
          </div>
          <dl className="zy-landing-faq">
            {copy.faq.map((item) => (
              <div key={item.q}>
                <dt>{item.q}</dt>
                <dd>{item.a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="zy-landing-cta">
          <LandingPixelIcon name="z" className="zy-landing-cta-mark" />
          <h2>{copy.ctaTitle}</h2>
          <p>{copy.ctaLead}</p>
          <div className="zy-landing-hero-actions">
            <Link href="/signup" className="zy-landing-btn zy-landing-btn-ink">
              {copy.ctaPrimary}
            </Link>
            <Link href="/login" className="zy-landing-btn zy-landing-btn-cta-ghost">
              {copy.ctaSecondary}
            </Link>
          </div>
        </section>
      </main>
      <LandingFooter />
    </div>
  );
}
