import { NextResponse, type NextRequest } from "next/server";

const ACCESS_TOKEN_COOKIE = "app_access_token";
const PROTECTED_PREFIXES = ["/account", "/dashboard"];
const AUTH_PAGES = ["/login", "/register"];

/**
 * Next.js 16 Route Guard (equivalent to ASP.NET Core auth middleware).
 * Redirects unauthenticated users away from protected routes and redirects
 * already-signed-in users away from /login and /register.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = request.cookies.has(ACCESS_TOKEN_COOKIE);

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  if (isProtected && !hasSession) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const isAuthPage = AUTH_PAGES.includes(pathname);
  if (isAuthPage && hasSession) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
