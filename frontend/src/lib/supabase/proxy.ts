import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isLocale, LOCALE_KEY, preferredLocale, resolveLocale } from "@/lib/i18n";

const LOCALE_COOKIE = {
  path: "/",
  maxAge: 31536000,
  sameSite: "lax" as const,
};

function isCrawler(userAgent: string | null) {
  if (!userAgent) return false;
  return /bot|crawl|spider|slurp|bingpreview|facebookexternalhit/i.test(userAgent);
}

function applyLocaleCookie(response: NextResponse, locale: "fr" | "en") {
  response.cookies.set(LOCALE_KEY, locale, LOCALE_COOKIE);
  return response;
}

export async function updateSession(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-zyliad-path", request.nextUrl.pathname);

  let supabaseResponse = NextResponse.next({
    request: { headers: requestHeaders },
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({
            request: { headers: requestHeaders },
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
          Object.entries(headers).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value),
          );
        },
      },
    },
  );

  let claims: { is_anonymous?: boolean } | undefined;
  try {
    const { data } = await supabase.auth.getClaims();
    claims = data?.claims as { is_anonymous?: boolean } | undefined;
  } catch {
    // Dummy CI credentials or a transient auth outage must not take down public pages.
    claims = undefined;
  }
  const authenticated = Boolean(claims) && claims?.is_anonymous !== true;
  const path = request.nextUrl.pathname;
  const isPrivate = path === "/studio" || path.startsWith("/studio/");
  const cookieLocale = request.cookies.get(LOCALE_KEY)?.value ?? null;
  const acceptLanguage = request.headers.get("accept-language");
  const locale = resolveLocale({
    path,
    cookie: cookieLocale,
    acceptLanguage,
  });
  const launchLocale = preferredLocale({
    cookie: cookieLocale,
    acceptLanguage,
  });
  const crawler = isCrawler(request.headers.get("user-agent"));

  if (!authenticated && isPrivate) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return applyLocaleCookie(NextResponse.redirect(url), locale);
  }

  if (authenticated && (path === "/login" || path === "/signup")) {
    const url = request.nextUrl.clone();
    url.pathname = "/studio";
    return applyLocaleCookie(NextResponse.redirect(url), locale);
  }

  if (path === "/" && launchLocale === "en" && !crawler) {
    const url = request.nextUrl.clone();
    url.pathname = "/en";
    return applyLocaleCookie(NextResponse.redirect(url), "en");
  }

  if (!crawler && !isLocale(cookieLocale)) {
    applyLocaleCookie(supabaseResponse, path === "/" ? "fr" : locale);
  }

  return supabaseResponse;
}
