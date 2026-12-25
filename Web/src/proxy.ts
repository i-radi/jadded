import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/config/env";
import {
  buildContentSecurityPolicy,
  parseMediaOrigins,
} from "@/config/security-headers";
import {
  LANG_COOKIE,
  LANG_COOKIE_MAX_AGE,
  LANG_PARAM,
  isWebLang,
  parseLang,
  type WebLang,
} from "@/lib/i18n/lang";
import { checkLanding } from "@/lib/seo/landing-gate";
import { parseLandingPath } from "@/lib/seo/landing-paths";

const ACCESS_TOKEN_COOKIE = "app_access_token";
const REFRESH_TOKEN_COOKIE = "app_refresh_token";
const SESSION_USER_COOKIE = "app_session_user";
const PROTECTED_PREFIXES = [
  "/account",
  "/admin",
  "/complete-profile",
  "/sell",
  "/my-listings",
  "/favorites",
];
const AUTH_PAGES = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
];
const PASSWORD_PAGES = ["/forgot-password", "/reset-password"];

function isAdminCookie(rawUser?: string): boolean {
  if (!rawUser) return false;
  try {
    const parsed = JSON.parse(rawUser) as { role?: string; roles?: string[] };
    return parsed.role === "Admin" || (Array.isArray(parsed.roles) && parsed.roles.includes("Admin"));
  } catch {
    return false;
  }
}

let warnedAboutMedia = false;

function withSecurityHeaders(response: NextResponse): NextResponse {
  if (
    !warnedAboutMedia &&
    parseMediaOrigins(env.MEDIA_PUBLIC_ORIGINS).length === 0
  ) {
    warnedAboutMedia = true;
    console.warn(
      "MEDIA_PUBLIC_ORIGINS is not set: the Content-Security-Policy allows images from any https origin."
    );
  }
  response.headers.set(
    "Content-Security-Policy",
    buildContentSecurityPolicy({
      mediaOrigins: env.MEDIA_PUBLIC_ORIGINS,
      privateMediaOrigins: env.MEDIA_PRIVATE_ORIGINS,
      apiBaseUrl: env.API_BASE_URL,
      sentryDsns: [env.NEXT_PUBLIC_SENTRY_DSN, env.SENTRY_DSN],
      isDevelopment: env.NODE_ENV === "development",
    })
  );
  return response;
}

/** `/ar/...` and `/en/...` are internal; public links use `?lang=`. */
const LANG_PREFIX = /^\/(ar|en)(\/.*)?$/;

/**
 * Next.js 16 proxy: language routing (R53) and route guard.
 *
 * The language is `?lang=`, then the cookie, then Arabic (no `Accept-Language`
 * sniffing: crawlers must get Arabic). The request is rewritten to the internal
 * `app/[lang]` segment, so public URLs do not change.
 *
 * The guard redirects unauthenticated users away from protected routes, enforces
 * Admin role on /admin/*, and redirects signed-in users away from the auth pages.
 * The one exception: a signed-in social-only user setting a first password
 * (`?intent=set-password`, linked from /account) may use the password pages.
 *
 * Public (guest) routes are everything NOT listed in PROTECTED_PREFIXES.
 */
export async function proxy(request: NextRequest) {
  return withSecurityHeaders(await route(request));
}

async function route(request: NextRequest): Promise<NextResponse> {
  const prefixed = LANG_PREFIX.exec(request.nextUrl.pathname);
  if (prefixed) {
    const url = new URL(request.nextUrl);
    url.pathname = prefixed[2] ?? "/";
    url.searchParams.set(LANG_PARAM, prefixed[1]!);
    return NextResponse.redirect(url, 308);
  }

  const requested = request.nextUrl.searchParams.get(LANG_PARAM);
  const chosen = isWebLang(requested) ? requested : null;
  const lang = chosen ?? parseLang(request.cookies.get(LANG_COOKIE)?.value);

  const response =
    guard(request) ??
    (await landing(request, lang)) ??
    rewrite(request, lang, chosen);
  if (chosen) {
    response.cookies.set(LANG_COOKIE, chosen, {
      path: "/",
      sameSite: "lax",
      maxAge: LANG_COOKIE_MAX_AGE,
      secure: env.NODE_ENV === "production",
    });
  }
  return response;
}

/** Real 404 / 308 for unknown or renamed landing slugs (STORY-059). */
async function landing(
  request: NextRequest,
  lang: WebLang
): Promise<NextResponse | null> {
  const slugs = parseLandingPath(request.nextUrl.pathname);
  if (!slugs || env.NEXT_PUBLIC_DEMO_MODE) return null;

  const gate = await checkLanding(slugs, env.API_BASE_URL);
  if (gate.status === "ok") return null;

  const url = new URL(request.nextUrl);
  if (gate.status === "redirect") {
    url.pathname = gate.path;
    return NextResponse.redirect(url, 308);
  }
  // No such route: the catch-all answers 404 with the localised page.
  url.pathname = `/${lang}/landing/missing`;
  return NextResponse.rewrite(url);
}

function rewrite(
  request: NextRequest,
  lang: WebLang,
  chosen: WebLang | null
): NextResponse {
  const url = new URL(request.nextUrl);
  url.pathname = `/${lang}${url.pathname === "/" ? "" : url.pathname}`;
  if (!chosen) return NextResponse.rewrite(url);

  // Server code reading the cookie must see the language of this very request.
  request.cookies.set(LANG_COOKIE, chosen);
  return NextResponse.rewrite(url, { request: { headers: request.headers } });
}

/** A redirect, or `null` to carry on. Works on the public (unprefixed) path. */
function guard(request: NextRequest): NextResponse | null {
  const { pathname } = request.nextUrl;
  const hasSession =
    request.cookies.has(ACCESS_TOKEN_COOKIE) ||
    request.cookies.has(REFRESH_TOKEN_COOKIE);

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  if (isProtected && !hasSession) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set(
      "redirect",
      `${pathname}${request.nextUrl.search}`
    );
    return NextResponse.redirect(loginUrl);
  }

  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  if (isAdminRoute && !isAdminCookie(request.cookies.get(SESSION_USER_COOKIE)?.value)) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  const isAuthPage = AUTH_PAGES.includes(pathname);
  const isSettingPassword =
    PASSWORD_PAGES.includes(pathname) &&
    request.nextUrl.searchParams.get("intent") === "set-password";
  if (isAuthPage && hasSession && !isSettingPassword) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return null;
}

export const config = {
  // Not: the BFF, Next internals, `.well-known`, or files with an extension.
  matcher: ["/((?!api/|api$|_next/|\\.well-known/|.*\\.[^/]*$).*)"],
};
