import { absoluteUrl, SITE_BRAND, SITE_NAME } from "@/lib/site";

export function HomeJsonLd({
  locale,
  title,
  description,
}: {
  locale: "fr" | "en";
  title: string;
  description: string;
}) {
  const pagePath = locale === "en" ? "/en" : "/";
  const pageUrl = absoluteUrl(pagePath);
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${absoluteUrl("/")}#organization`,
        name: SITE_NAME,
        alternateName: SITE_BRAND,
        url: absoluteUrl("/"),
        description,
        logo: {
          "@type": "ImageObject",
          url: absoluteUrl("/zyliad-logo.png"),
          width: 180,
          height: 180,
        },
      },
      {
        "@type": "WebApplication",
        "@id": `${absoluteUrl("/")}#app`,
        name: SITE_NAME,
        alternateName: SITE_BRAND,
        url: absoluteUrl("/"),
        description,
        applicationCategory: "MultimediaApplication",
        operatingSystem: "Web",
        browserRequirements: "Requires JavaScript",
        inLanguage: ["fr", "en"],
        featureList:
          locale === "en"
            ? [
                "Video creation",
                "Series",
                "Production",
                "Editor",
                "Characters",
                "Content",
              ]
            : [
                "Création vidéo",
                "Séries",
                "Production",
                "Éditeur",
                "Personnages",
                "Contenu",
              ],
        image: absoluteUrl("/zyliad-video/screenshots/01-landing.png"),
        publisher: { "@id": `${absoluteUrl("/")}#organization` },
      },
      {
        "@type": "WebSite",
        "@id": `${absoluteUrl("/")}#website`,
        name: SITE_NAME,
        url: absoluteUrl("/"),
        inLanguage: ["fr", "en"],
        publisher: { "@id": `${absoluteUrl("/")}#organization` },
      },
      {
        "@type": "WebPage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: title,
        description,
        inLanguage: locale,
        isPartOf: { "@id": `${absoluteUrl("/")}#website` },
        about: { "@id": `${absoluteUrl("/")}#app` },
        publisher: { "@id": `${absoluteUrl("/")}#organization` },
        primaryImageOfPage: {
          "@type": "ImageObject",
          url: absoluteUrl("/zyliad-video/screenshots/01-landing.png"),
        },
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
