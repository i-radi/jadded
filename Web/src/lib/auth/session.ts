import "server-only";
import { cookies } from "next/headers";
import { env } from "@/config/env";
import type { AuthUser } from "@/types/common";

export const ACCESS_TOKEN_COOKIE = "app_access_token";
export const REFRESH_TOKEN_COOKIE = "app_refresh_token";
export const SESSION_USER_COOKIE = "app_session_user";

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: env.AUTH_COOKIE_SECURE || env.NODE_ENV === "production",
  path: "/",
};

export async function setAuthCookies(params: {
  accessToken: string;
  refreshToken?: string;
  user?: AuthUser;
  accessTokenMaxAge?: number;
}) {
  const cookieStore = await cookies();

  cookieStore.set(ACCESS_TOKEN_COOKIE, params.accessToken, {
    ...BASE_COOKIE_OPTIONS,
    maxAge: params.accessTokenMaxAge ?? 60 * 60, // 1 hour default
  });

  if (params.refreshToken) {
    cookieStore.set(REFRESH_TOKEN_COOKIE, params.refreshToken, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 60 * 60 * 24 * 14, // 14 days
    });
  }

  if (params.user) {
    cookieStore.set(SESSION_USER_COOKIE, JSON.stringify(params.user), {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 60 * 60 * 24 * 14,
    });
  }
}

export async function setSessionUserCookie(user: AuthUser) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_USER_COOKIE, JSON.stringify(user), {
    ...BASE_COOKIE_OPTIONS,
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearAuthCookies() {
  const cookieStore = await cookies();
  cookieStore.delete(ACCESS_TOKEN_COOKIE);
  cookieStore.delete(REFRESH_TOKEN_COOKIE);
  cookieStore.delete(SESSION_USER_COOKIE);
}

export async function getAccessToken(): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;
}

export async function getRefreshToken(): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;
}

export async function getSessionUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_USER_COOKIE)?.value;
  if (!raw) return null;

  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}
