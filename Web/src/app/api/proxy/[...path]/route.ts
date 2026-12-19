import { NextRequest, NextResponse } from "next/server";
import { env } from "@/config/env";
import {
  clearAuthCookies,
  getAccessToken,
  getRefreshToken,
  setAuthCookies,
} from "@/lib/auth/session";
import type { AuthTokenResponse } from "@/types/common";

async function tryRefreshAccessToken(): Promise<string | null> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return null;

  const base = env.API_BASE_URL.replace(/\/$/, "");
  const refreshPath = env.AUTH_REFRESH_PATH.startsWith("/")
    ? env.AUTH_REFRESH_PATH
    : `/${env.AUTH_REFRESH_PATH}`;

  try {
    const res = await fetch(`${base}${refreshPath}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
      signal: AbortSignal.timeout(env.API_TIMEOUT_MS),
    });

    if (!res.ok) {
      await clearAuthCookies();
      return null;
    }

    const raw = (await res.json()) as
      | AuthTokenResponse
      | { success?: boolean; data?: AuthTokenResponse };
    const tokens =
      raw &&
      typeof raw === "object" &&
      "success" in raw &&
      raw.success === true &&
      raw.data
        ? raw.data
        : (raw as AuthTokenResponse);
    await setAuthCookies({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: tokens.user,
      accessTokenMaxAge: tokens.expiresIn,
    });
    return tokens.accessToken;
  } catch {
    return null;
  }
}

async function handleProxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  const targetPath = path.join("/");
  const base = env.API_BASE_URL.replace(/\/$/, "");
  const queryString = request.nextUrl.search;
  const targetUrl = `${base}/${targetPath}${queryString}`;

  const correlationId =
    request.headers.get("x-request-id") ??
    request.headers.get("x-correlation-id") ??
    crypto.randomUUID();

  const body =
    request.method === "GET" || request.method === "HEAD"
      ? undefined
      : await request.arrayBuffer();

  const buildHeaders = (token?: string) => {
    const headers = new Headers();
    const contentType = request.headers.get("content-type");
    if (contentType) headers.set("Content-Type", contentType);
    headers.set("Accept", "application/json, application/problem+json");
    headers.set("X-Request-Id", correlationId);
    headers.set("X-Correlation-Id", correlationId);
    const idempotencyKey = request.headers.get("x-idempotency-key");
    if (idempotencyKey) headers.set("X-Idempotency-Key", idempotencyKey);
    const acceptLanguage = request.headers.get("accept-language");
    if (acceptLanguage) headers.set("Accept-Language", acceptLanguage);
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return headers;
  };

  try {
    const accessToken = await getAccessToken();
    let upstream = await fetch(targetUrl, {
      method: request.method,
      headers: buildHeaders(accessToken),
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(env.API_TIMEOUT_MS),
    });

    // Transparent silent refresh on 401 Unauthorized
    if (upstream.status === 401) {
      const newAccessToken = await tryRefreshAccessToken();
      if (newAccessToken) {
        upstream = await fetch(targetUrl, {
          method: request.method,
          headers: buildHeaders(newAccessToken),
          body,
          cache: "no-store",
          signal: AbortSignal.timeout(env.API_TIMEOUT_MS),
        });
      }
    }

    const responseBody = await upstream.arrayBuffer();
    const responseHeaders = new Headers();
    const upstreamContentType = upstream.headers.get("content-type");
    if (upstreamContentType) {
      responseHeaders.set("Content-Type", upstreamContentType);
    }
    const cacheControl = upstream.headers.get("cache-control");
    if (cacheControl) {
      responseHeaders.set("Cache-Control", cacheControl);
    }
    const upstreamRequestId =
      upstream.headers.get("x-request-id") ?? correlationId;
    responseHeaders.set("X-Request-Id", upstreamRequestId);
    responseHeaders.set("X-Correlation-Id", upstreamRequestId);
    const retryAfter = upstream.headers.get("retry-after");
    if (retryAfter) responseHeaders.set("Retry-After", retryAfter);
    const idempotencyReplayed = upstream.headers.get("x-idempotency-replayed");
    if (idempotencyReplayed) {
      responseHeaders.set("X-Idempotency-Replayed", idempotencyReplayed);
    }

    return new NextResponse(responseBody, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    return NextResponse.json(
      {
        title: "Upstream API unavailable",
        detail: "Failed to reach the backend service.",
        status: 502,
        requestId: correlationId,
        traceId: correlationId,
      },
      {
        status: 502,
        headers: {
          "X-Request-Id": correlationId,
          "X-Correlation-Id": correlationId,
        },
      }
    );
  }
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PUT = handleProxy;
export const PATCH = handleProxy;
export const DELETE = handleProxy;
