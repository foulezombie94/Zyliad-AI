import { HomeJsonLd } from "@/components/landing/HomeJsonLd";
import { LandingPage } from "@/components/landing/LandingPage";
import { HOME_META, homeMetadata } from "@/lib/homeMeta";

export const metadata = homeMetadata("fr");

export default function Home() {
  const meta = HOME_META.fr;
  return (
    <>
      <HomeJsonLd locale="fr" title={meta.title} description={meta.description} />
      <LandingPage />
    </>
  );
}
