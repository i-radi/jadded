/**
 * Used by `proxy.ts`: with Cache Components a page has already answered 200 by
 * the time it can look a slug up, so a real 404 or 308 has to come from here.
 */
import { landingPath, type LandingSlugs } from "@/lib/seo/landing-paths";

export type LandingGate =
  | { status: "ok" }
  | { status: "missing" }
  | { status: "redirect"; path: string };

const TTL_MS = 60_000;
const MAX_ENTRIES = 500;
const TIMEOUT_MS = 3000;

const cache = new Map<string, { value: LandingGate; expires: number }>();

export function clearLandingGateCache(): void {
  cache.clear();
}

/** An API that is down or odd lets the request through; the page handles it. */
export async function checkLanding(
  slugs: LandingSlugs,
  apiBaseUrl: string
): Promise<LandingGate> {
  const query = new URLSearchParams();
  if (slugs.category) query.set("category", slugs.category);
  if (slugs.district) query.set("district", slugs.district);
  const key = query.toString();

  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;

  let value: LandingGate;
  try {
    const response = await fetch(
      `${apiBaseUrl.replace(/\/$/, "")}/seo/resolve?${key}`,
      {
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      }
    );
    if (response.status === 404) {
      value = { status: "missing" };
    } else if (response.ok) {
      const payload = (await response.json()) as {
        data?: Record<string, unknown>;
      };
      const data = payload.data ?? (payload as Record<string, unknown>);
      const canonical = (name: string, asked?: string) => {
        const slug = data[name];
        return asked && typeof slug === "string" && slug ? slug : asked;
      };
      const category = canonical("canonicalCategorySlug", slugs.category);
      const district = canonical("canonicalDistrictSlug", slugs.district);
      value =
        category === slugs.category && district === slugs.district
          ? { status: "ok" }
          : { status: "redirect", path: landingPath({ category, district }) };
    } else {
      return { status: "ok" };
    }
  } catch {
    return { status: "ok" };
  }

  if (cache.size >= MAX_ENTRIES) cache.clear();
  cache.set(key, { value, expires: Date.now() + TTL_MS });
  return value;
}
