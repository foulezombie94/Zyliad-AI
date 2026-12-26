import { absoluteUrl } from "@/lib/site";

export function GET() {
  const body = `# Zyliad AI

> Zyliad is an AI video studio that turns one prompt into a finished video for TikTok, Reels, and Shorts: scripts, images, characters, editing, and captions. Zyliad est un studio IA qui transforme un prompt en vidéo finie pour TikTok, Reels et Shorts : scripts, images, personnages, montage et sous-titres.

## Pages

- [Home](${absoluteUrl("/")}): French landing page. Générateur de vidéos IA pour TikTok, Reels et Shorts
- [English home](${absoluteUrl("/en")}): English landing page. AI Video Generator for TikTok, Reels and Shorts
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
