import { absoluteUrl } from "@/lib/site";

export function GET() {
  const body = `# Zyliad AI

> Zyliad is an all-in-one AI video studio that turns text prompts into ready-to-publish short-form videos in minutes: scripts, AI images, characters, scenes, and subtitles. Zyliad est un studio de création vidéo IA qui transforme une idée ou un prompt en vidéo complète : scénario, personnages, scènes, montage et sous-titres, réunis au même endroit.

## Pages

- [Home](${absoluteUrl("/")}): French landing page. Créez des vidéos IA pour TikTok, Reels et Shorts
- [English home](${absoluteUrl("/en")}): English landing page. AI Video Generator for TikTok, Reels & Shorts
- [About](${absoluteUrl("/about")}): Who, how, and why
- [Privacy](${absoluteUrl("/privacy")}): Account, locale, and media storage
- [Terms](${absoluteUrl("/terms")}): Account, credits, and generated files
- [Contact](${absoluteUrl("/contact")}): Studio access, no public email published
- [Sign up](${absoluteUrl("/signup")}): Create an account. 120 credits are included at signup.
- [Log in](${absoluteUrl("/login")}): Sign in to an existing account

## Product

- Video creation: text to video, several models, 9:16 and 16:9
- Series: episodes that keep the same cast
- Production: script, storyboard, shots, and export
- Editor: timeline, voice, music, and subtitles
- Characters: faces and outfits that stay consistent
- Content: Shorts, YouTube, and square formats

## Optional

- [Sitemap](${absoluteUrl("/sitemap.xml")}): Public URLs
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
