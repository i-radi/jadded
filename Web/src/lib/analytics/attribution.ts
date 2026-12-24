import { env } from "@/config/env";

/** First-touch campaign data, sent with every sign-up (STORY-053). */
export interface Attribution {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  referrerHost?: string;
  landingPath?: string;
}

export const ATTRIBUTION_STORAGE_KEY = "jadded_attribution";
export const ATTRIBUTION_TTL_MS = 90 * 24 * 60 * 60 * 1000;

const UTM_PARAMS = [
  ["utm_source", "utmSource"],
  ["utm_medium", "utmMedium"],
  ["utm_campaign", "utmCampaign"],
  ["utm_content", "utmContent"],
] as const;

const LIMITS: Record<keyof Attribution, number> = {
  utmSource: 200,
  utmMedium: 200,
  utmCampaign: 200,
  utmContent: 200,
  referrerHost: 200,
  landingPath: 300,
};

function clean(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.replace(/\p{Cc}/gu, "").trim().slice(0, max).trim();
  return text || undefined;
}

function sanitise(source: Record<string, unknown>): Attribution {
  const result: Attribution = {};
  for (const key of Object.keys(LIMITS) as (keyof Attribution)[]) {
    const value = clean(source[key], LIMITS[key]);
    if (value) result[key] = value;
  }
  return result;
}

/** What was stored on the first campaign landing, if it is under 90 days old. */
export function getAttribution(): Attribution | undefined {
  try {
    const stored = JSON.parse(
      window.localStorage.getItem(ATTRIBUTION_STORAGE_KEY) ?? "null"
    ) as Record<string, unknown> | null;
    if (!stored || typeof stored.at !== "number") return undefined;
    if (Date.now() - stored.at >= ATTRIBUTION_TTL_MS) return undefined;
    const result = sanitise(stored);
    return Object.keys(result).length > 0 ? result : undefined;
  } catch {
    return undefined;
  }
}

function utmValues(url: URL): Record<string, unknown> | null {
  const found: Record<string, unknown> = {};
  for (const [param, key] of UTM_PARAMS) {
    found[key] = url.searchParams.get(param);
  }
  return Object.keys(sanitise(found)).length > 0 ? found : null;
}

/** The protected page a guest was sent to sign in for (`?redirect=`). */
function redirectTarget(url: URL): URL | null {
  const redirect = url.searchParams.get("redirect");
  if (!redirect?.startsWith("/")) return null;
  const target = new URL(redirect, url.origin);
  return target.origin === url.origin ? target : null;
}

/**
 * Stores the UTM values of the current landing. First-touch: an unexpired record
 * is never overwritten. First-party only, so it does not depend on consent.
 */
export function captureAttribution(): void {
  if (env.NEXT_PUBLIC_DEMO_MODE || getAttribution()) return;
  try {
    const url = new URL(window.location.href);
    let landing = url;
    let found = utmValues(url);
    if (!found) {
      const target = redirectTarget(url);
      found = target && utmValues(target);
      if (!target || !found) return;
      landing = target;
    }

    if (document.referrer) {
      const host = new URL(document.referrer).hostname;
      if (host !== url.hostname) found.referrerHost = host;
    }
    found.landingPath = landing.pathname;

    window.localStorage.setItem(
      ATTRIBUTION_STORAGE_KEY,
      JSON.stringify({ ...sanitise(found), at: Date.now() })
    );
  } catch {
    // Blocked storage or an odd referrer: the visit is simply not attributed.
  }
}
