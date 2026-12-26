import { HomeJsonLd } from "@/components/landing/HomeJsonLd";
import { LandingPage } from "@/components/landing/LandingPage";
import { HOME_META, homeMetadata } from "@/lib/homeMeta";

export const metadata = homeMetadata("en");

export default function EnglishHome() {
  const meta = HOME_META.en;
  return (
    <>
      <HomeJsonLd locale="en" title={meta.title} description={meta.description} />
      <LandingPage />
    </>
  );
}
