import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site";

type RobotsRule = {
  userAgent: string;
  allow: string;
  disallow: string[];
};

const studioDisallow = ["/studio", "/studio/"];

const namedAgents = [
  // Search engines
  "Googlebot",
  "bingbot",
  "Applebot",
  "DuckDuckBot",
  "YandexBot",
  "Baiduspider",
  "Yeti",
  "SeznamBot",
  "PetalBot",
  "Qwantify",
  // AI search
  "OAI-SearchBot",
  "Claude-SearchBot",
  "PerplexityBot",
  "meta-webindexer",
  "Amzn-SearchBot",
  "MistralAI-Index",
  "DuckAssistBot",
  // User-triggered fetchers
  "ChatGPT-User",
  "Claude-User",
  "Perplexity-User",
  "meta-externalfetcher",
  "Amzn-User",
  "MistralAI-User",
  "Google-CloudVertexBot",
  // Training and broad AI index
  "GPTBot",
  "ClaudeBot",
  "Google-Extended",
  "Applebot-Extended",
  "meta-externalagent",
  "Amazonbot",
  "MistralAI-Training",
  "CCBot",
  "Bytespider",
  // Social previews
  "BingPreview",
  "FacebookBot",
  "facebookexternalhit",
  // Other search crawlers
  "Slurp",
  "Sogou",
  "Exabot",
  "YandexAdditional",
  "YandexAdditionalBot",
  // SEO audit tools
  "AhrefsBot",
  "SemrushBot",
  "MJ12bot",
  "DotBot",
  "DataForSeoBot",
  "SiteAuditBot",
  "Screaming Frog SEO Spider",
];

function rule(userAgent: string): RobotsRule {
  return {
    userAgent,
    allow: "/",
    disallow: studioDisallow,
  };
}

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [rule("*"), ...namedAgents.map(rule)],
    sitemap: `${getSiteUrl()}/sitemap.xml`,
  };
}
