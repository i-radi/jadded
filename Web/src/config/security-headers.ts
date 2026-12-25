/**
 * Web security headers (STORY-056). Imported by `next.config.ts` (static
 * headers) and `src/proxy.ts` (CSP, which needs runtime env), so it must stay
 * free of path aliases and of `process.env`.
 */
export const STATIC_SECURITY_HEADERS: { key: string; value: string }[] = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(), geolocation=(self)",
  },
];

export interface ContentSecurityPolicyOptions {
  /** Space/comma separated public media hosts (`MEDIA_PUBLIC_ORIGINS`). */
  mediaOrigins?: string;
  /** Hosts of the signed video URLs (`MEDIA_PRIVATE_ORIGINS`). */
  privateMediaOrigins?: string;
  apiBaseUrl?: string;
  sentryDsns?: (string | undefined)[];
  isDevelopment?: boolean;
}

/** Origin of an http(s) URL or bare host name; `null` when unusable. */
function toOrigin(value: string | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(
      trimmed.includes("://") ? trimmed : `https://${trimmed}`
    );
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.origin
      : null;
  } catch {
    return null;
  }
}

function origins(values: (string | undefined)[]): string[] {
  return [
    ...new Set(
      values.map(toOrigin).filter((origin): origin is string => origin !== null)
    ),
  ];
}

export function parseMediaOrigins(value: string | undefined): string[] {
  return origins((value ?? "").split(/[\s,]+/));
}

export function buildContentSecurityPolicy({
  mediaOrigins,
  privateMediaOrigins,
  apiBaseUrl,
  sentryDsns = [],
  isDevelopment = false,
}: ContentSecurityPolicyOptions): string {
  const media = parseMediaOrigins(mediaOrigins);
  const privateMedia = parseMediaOrigins(privateMediaOrigins);
  const directives: [string, ...string[]][] = [
    ["default-src", "'self'"],
    [
      "script-src",
      "'self'",
      "'unsafe-inline'",
      ...(isDevelopment ? ["'unsafe-eval'"] : []),
      "https://www.googletagmanager.com",
      "https://connect.facebook.net",
      "https://www.clarity.ms",
      "https://*.clarity.ms",
      "https://accounts.google.com/gsi/client",
    ],
    [
      "style-src",
      "'self'",
      "'unsafe-inline'",
      "https://accounts.google.com/gsi/style",
    ],
    [
      "img-src",
      "'self'",
      "data:",
      "blob:",
      // Unknown media host: allow any https image rather than break photos.
      ...(media.length > 0 ? media : ["https:"]),
      "https://*.google-analytics.com",
      "https://www.googletagmanager.com",
      "https://www.facebook.com",
      "https://*.clarity.ms",
      "https://c.bing.com",
    ],
    [
      "media-src",
      "'self'",
      "blob:",
      ...(privateMedia.length > 0 ? privateMedia : ["https:"]),
      // The local storage provider serves videos from the API over http.
      ...(isDevelopment ? origins([apiBaseUrl]) : []),
    ],
    [
      "connect-src",
      "'self'",
      ...origins([apiBaseUrl]),
      ...origins(sentryDsns),
      ...(isDevelopment ? ["ws:"] : []),
      "https://*.google-analytics.com",
      "https://*.analytics.google.com",
      "https://*.googletagmanager.com",
      "https://www.facebook.com",
      "https://connect.facebook.net",
      "https://*.clarity.ms",
      "https://c.bing.com",
      "https://accounts.google.com/gsi/",
    ],
    ["frame-src", "https://accounts.google.com/gsi/", "https://www.facebook.com"],
    ["font-src", "'self'"],
    ["worker-src", "'self'", "blob:"],
    ["object-src", "'none'"],
    ["base-uri", "'self'"],
    ["form-action", "'self'", "https://www.facebook.com"],
    ["frame-ancestors", "'none'"],
  ];
  if (!isDevelopment) directives.push(["upgrade-insecure-requests"]);

  return directives.map((directive) => directive.join(" ")).join("; ");
}
