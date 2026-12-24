/**
 * Rewrites API-relative media URLs (`/api/...`) so the browser loads them
 * through the BFF proxy (`/api/proxy/...`). Absolute and blob URLs pass through.
 */
export function resolveApiMediaUrl(url: string): string {
  if (url.startsWith("/api/") && !url.startsWith("/api/proxy/")) {
    return `/api/proxy/${url.slice("/api/".length)}`;
  }
  return url;
}

/**
 * True when a URL is safe to use as an `<img src>` / link target: a
 * same-origin path, or an http(s) / blob URL. Rejects `javascript:`, `data:`
 * and protocol-relative values, which may arrive in user-submitted fields.
 */
export function isSafeMediaUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith("/")) return !trimmed.startsWith("//");
  return /^(https?:\/\/|blob:)/i.test(trimmed);
}

/** True when a URL is an absolute http(s) URL (safe to redirect the browser to). */
export function isHttpUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
