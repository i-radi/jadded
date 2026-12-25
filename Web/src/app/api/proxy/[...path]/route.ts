import { NextRequest, NextResponse } from "next/server";
import { env } from "@/config/env";
import { clientIpHeaders } from "@/lib/api/client-ip";
import { refreshSession, sessionBusyResponse } from "@/lib/auth/refresh";
import { LANG_COOKIE, parseLang } from "@/lib/i18n/lang";
import { getAccessToken } from "@/lib/auth/session";

const VIDEO_UPLOAD_TIMEOUT_MS = 180_000;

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

  // A phone video over mobile data does not fit the default timeout (STORY-038).
  const timeoutMs =
    request.method === "POST" && targetPath === "listings/media/video"
      ? VIDEO_UPLOAD_TIMEOUT_MS
      : env.API_TIMEOUT_MS;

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
    // The site language (cookie), never the browser's own list.
    headers.set(
      "Accept-Language",
      parseLang(request.cookies.get(LANG_COOKIE)?.value)
    );
    // Video seeking against the local storage provider (development).
    const range = request.headers.get("range");
    if (range) headers.set("Range", range);
    if (token) headers.set("Authorization", `Bearer ${token}`);
    for (const [name, value] of Object.entries(
      clientIpHeaders(request.headers)
    )) {
      headers.set(name, value);
    }
    return headers;
  };

  const send = (token?: string) =>
    fetch(targetUrl, {
      method: request.method,
      headers: buildHeaders(token),
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });

  try {
    let accessToken = await getAccessToken();
    let refreshed = false;
    // The access cookie expired: refresh first, so that public endpoints do not
    // silently answer as if the caller were a guest (blocking depends on it).
    if (!accessToken) {
      const refresh = await refreshSession(request.headers);
      if (refresh.status === "busy") return sessionBusyResponse();
      if (refresh.status === "ok") accessToken = refresh.tokens.accessToken;
      refreshed = refresh.status !== "none";
    }

    let upstream = await send(accessToken);

    // Transparent silent refresh on 401 Unauthorized
    if (upstream.status === 401 && !refreshed) {
      const refresh = await refreshSession(request.headers);
      if (refresh.status === "busy") return sessionBusyResponse();
      if (refresh.status === "ok") {
        upstream = await send(refresh.tokens.accessToken);
      }
    }

    const responseBody = await upstream.arrayBuffer();
    const responseHeaders = new Headers();
    const upstreamContentType = upstream.headers.get("content-type");
    if (upstreamContentType) {
      responseHeaders.set("Content-Type", upstreamContentType);
    }
    // CSV exports are downloads: the file name travels in this header.
    const disposition = upstream.headers.get("content-disposition");
    if (disposition) responseHeaders.set("Content-Disposition", disposition);
    for (const name of ["Content-Range", "Accept-Ranges"]) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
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
