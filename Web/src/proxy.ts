import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/config/env";
import {
  buildContentSecurityPolicy,
  parseMediaOrigins,
} from "@/config/security-headers";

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
      apiBaseUrl: env.API_BASE_URL,
      sentryDsns: [env.NEXT_PUBLIC_SENTRY_DSN, env.SENTRY_DSN],
      isDevelopment: env.NODE_ENV === "development",
    })
  );
  return response;
}

/**
 * Next.js 16 Route Guard (equivalent to ASP.NET Core auth middleware).
 * Redirects unauthenticated users away from protected routes, enforces Admin
 * role on /admin/*, and redirects signed-in users away from the auth pages. The
 * one exception: a signed-in social-only user setting a first password
 * (`?intent=set-password`, linked from /account) may use the password pages.
 *
 * Public (guest) routes are everything NOT listed in PROTECTED_PREFIXES — in
 * particular the discovery feed `/` and listing detail `/listings/[id]`.
 */
export function proxy(request: NextRequest) {
  return withSecurityHeaders(guard(request));
}

function guard(request: NextRequest): NextResponse {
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

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
