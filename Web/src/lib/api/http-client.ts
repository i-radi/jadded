import { AppError } from "@/lib/errors/app-error";
import { parseProblemDetails } from "@/lib/errors/problem-details";
import { useUiStore } from "@/stores/ui-store";

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  timeoutMs?: number;
}

function buildUrl(
  baseUrl: string,
  path: string,
  query?: ApiRequestOptions["query"]
): string {
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const full = `${normalizedBase}${normalizedPath}`;

  if (!query) return full;

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  }
  const qs = params.toString();
  return qs ? `${full}?${qs}` : full;
}

async function parseResponseBody(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;

  const contentType = response.headers.get("content-type") ?? "";
  if (
    contentType.includes("application/json") ||
    contentType.includes("application/problem+json")
  ) {
    return response.json().catch(() => undefined);
  }
  return response.text().catch(() => undefined);
}

function parseRetryAfterSeconds(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const parsed = Number(headerValue.trim());
  if (Number.isFinite(parsed) && parsed > 0) {
    return Math.ceil(parsed);
  }
  return undefined;
}

export function createHttpClient(baseUrl: string) {
  async function request<TResponse>(
    method: string,
    path: string,
    options: ApiRequestOptions = {}
  ): Promise<TResponse> {
    const { body, query, headers, timeoutMs = 20_000, signal, ...rest } = options;
    const url = buildUrl(baseUrl, path, query);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const combinedSignal = signal
      ? AbortSignal.any([signal, controller.signal])
      : controller.signal;

    const requestHeaders = new Headers(headers);
    if (body !== undefined && !(body instanceof FormData)) {
      requestHeaders.set("Content-Type", "application/json");
    }
    if (!requestHeaders.has("Accept")) {
      requestHeaders.set("Accept", "application/json, application/problem+json");
    }

    // The API localises by the language of the screen, not the browser's own list.
    if (typeof window !== "undefined" && !requestHeaders.has("Accept-Language")) {
      const { dir } = useUiStore.getState();
      requestHeaders.set("Accept-Language", dir === "rtl" ? "ar" : "en");
    }

    try {
      const response = await fetch(url, {
        ...rest,
        method,
        headers: requestHeaders,
        body:
          body === undefined
            ? undefined
            : body instanceof FormData
              ? body
              : JSON.stringify(body),
        signal: combinedSignal,
      });

      const payload = await parseResponseBody(response);

      if (!response.ok) {
        const retryAfterSeconds = parseRetryAfterSeconds(
          response.headers.get("retry-after")
        );
        throw parseProblemDetails(response.status, payload, undefined, {
          retryAfterSeconds,
        });
      }

      if (
        payload &&
        typeof payload === "object" &&
        "success" in payload &&
        (payload as { success?: unknown }).success === true &&
        "data" in payload
      ) {
        return (payload as { data: TResponse }).data;
      }

      return payload as TResponse;
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }

      if (error instanceof DOMException && error.name === "AbortError") {
        throw new AppError({
          message: "The request timed out. Please try again.",
          code: "TIMEOUT",
          status: 408,
          cause: error,
        });
      }

      throw new AppError({
        message: "Unable to reach the server. Check your connection and try again.",
        code: "NETWORK_ERROR",
        status: 0,
        cause: error,
      });
    } finally {
      clearTimeout(timeoutId);
    }
  }

  return {
    get: <T>(path: string, options?: ApiRequestOptions) =>
      request<T>("GET", path, options),
    post: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
      request<T>("POST", path, { ...options, body }),
    put: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
      request<T>("PUT", path, { ...options, body }),
    patch: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
      request<T>("PATCH", path, { ...options, body }),
    delete: <T>(path: string, options?: ApiRequestOptions) =>
      request<T>("DELETE", path, options),
  };
}

/**
 * Default browser HTTP client pointing to the Next.js BFF proxy (/api/proxy).
 * Client Components never touch JWT tokens directly.
 */
export const apiClient = createHttpClient("/api/proxy");

/**
 * Dedicated client for BFF authentication routes (/api/auth/*).
 */
export const authHttpClient = createHttpClient("/api/auth");
