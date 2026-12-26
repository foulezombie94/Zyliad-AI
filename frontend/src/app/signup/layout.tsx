import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Créer un compte",
  description:
    "Créez un compte Zyliad. 120 crédits offerts pour vos premières vidéos.",
  alternates: { canonical: "/signup" },
  openGraph: {
    title: "Créer un compte · Zyliad AI",
    description:
      "Créez un compte Zyliad. 120 crédits offerts pour vos premières vidéos.",
    url: "/signup",
  },
};

export default function SignupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
