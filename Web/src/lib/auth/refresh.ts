import "server-only";
import { NextResponse } from "next/server";
import { env } from "@/config/env";
import { clientIpHeaders } from "@/lib/api/client-ip";
import {
  clearAuthCookies,
  getRefreshToken,
  setAuthCookies,
} from "@/lib/auth/session";
import type { AuthTokenResponse } from "@/types/common";

/**
 * Token rotation shared by both BFF routes. The API revokes every session when a
 * rotated refresh token is used again (R31), so parallel requests carrying the
 * same token must share one upstream call and receive the same new pair.
 */
type UpstreamRefresh =
  | { status: "ok"; tokens: AuthTokenResponse; headers: Headers }
  | { status: "expired"; httpStatus: number; payload: unknown; headers: Headers }
  /** Nothing is known to be wrong with the session: keep the cookies. */
  | { status: "busy" };

export type SessionRefresh = UpstreamRefresh | { status: "none" };

const REUSE_WINDOW_MS = 30_000;

const inFlight = new Map<
  string,
  { result: Promise<UpstreamRefresh>; expiresAt: number }
>();

async function callRefresh(
  refreshToken: string,
  incoming: Headers
): Promise<UpstreamRefresh> {
  const base = env.API_BASE_URL.replace(/\/$/, "");
  const path = env.AUTH_REFRESH_PATH.startsWith("/")
    ? env.AUTH_REFRESH_PATH
    : `/${env.AUTH_REFRESH_PATH}`;

  try {
    const response = await fetch(`${base}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, application/problem+json",
        ...clientIpHeaders(incoming),
      },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
      signal: AbortSignal.timeout(env.API_TIMEOUT_MS),
    });
    // 409: another request rotated this token a moment ago (R31 grace).
    if (
      response.status === 409 ||
      response.status === 429 ||
      response.status >= 500
    ) {
      return { status: "busy" };
    }

    const payload = (await response.json().catch(() => ({}))) as {
      success?: boolean;
      data?: AuthTokenResponse;
    } & Partial<AuthTokenResponse>;
    if (!response.ok) {
      return {
        status: "expired",
        httpStatus: response.status,
        payload,
        headers: response.headers,
      };
    }

    const tokens =
      payload.success === true && payload.data
        ? payload.data
        : (payload as AuthTokenResponse);
    return tokens.accessToken
      ? { status: "ok", tokens, headers: response.headers }
      : { status: "busy" };
  } catch {
    return { status: "busy" };
  }
}

function singleFlight(
  refreshToken: string,
  incoming: Headers
): Promise<UpstreamRefresh> {
  const now = Date.now();
  for (const [key, entry] of inFlight) {
    if (entry.expiresAt <= now) inFlight.delete(key);
  }

  const existing = inFlight.get(refreshToken);
  if (existing) return existing.result;

  const entry = {
    result: callRefresh(refreshToken, incoming),
    expiresAt: Number.POSITIVE_INFINITY,
  };
  inFlight.set(refreshToken, entry);
  void entry.result.then((outcome) => {
    if (outcome.status === "busy") inFlight.delete(refreshToken);
    else entry.expiresAt = Date.now() + REUSE_WINDOW_MS;
  });
  return entry.result;
}

/**
 * Refreshes the caller's session and updates its cookies: new pair on success,
 * cleared when the API rejects the token, untouched when busy.
 */
export async function refreshSession(
  incoming: Headers
): Promise<SessionRefresh> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return { status: "none" };

  const outcome = await singleFlight(refreshToken, incoming);
  if (outcome.status === "ok") {
    await setAuthCookies({
      accessToken: outcome.tokens.accessToken,
      refreshToken: outcome.tokens.refreshToken,
      user: outcome.tokens.user,
      accessTokenMaxAge: outcome.tokens.expiresIn,
    });
  } else if (outcome.status === "expired") {
    await clearAuthCookies();
  }
  return outcome;
}

/** The answer when a refresh could not be completed yet. */
export function sessionBusyResponse(): NextResponse {
  return NextResponse.json(
    { title: "Please try again", status: 503 },
    { status: 503, headers: { "Retry-After": "1" } }
  );
}

/** Test hook: the single-flight cache lives as long as the server process. */
export function resetRefreshCache(): void {
  inFlight.clear();
}
