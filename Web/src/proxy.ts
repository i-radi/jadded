import { NextResponse, type NextRequest } from "next/server";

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
