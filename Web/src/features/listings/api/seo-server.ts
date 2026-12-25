import "server-only";
import { cache } from "react";
import { cacheLife } from "next/cache";
import { headers } from "next/headers";
import { env } from "@/config/env";
import { clientIpHeaders } from "@/lib/api/client-ip";
import { createHttpClient } from "@/lib/api/http-client";
import { getAccessToken, getRefreshToken } from "@/lib/auth/session";
import {
  FALLBACK_PUBLIC_CONFIG,
  normalizePublicConfig,
} from "@/lib/config/public-config";
import { isAppError } from "@/lib/errors/app-error";
import type { WebLang } from "@/lib/i18n/lang";
import type { LandingSlugs } from "@/lib/seo/landing-paths";
import { SITEMAP_PAGE_SIZE } from "@/lib/seo/sitemap";
import { discoveryDemo } from "@/features/listings/api/discovery-demo";
import { FEED_PAGE_SIZE } from "@/features/listings/schemas/feed-search-params";
import type {
  PagedResult,
  PublicFeedQuery,
  PublicListingSummary,
} from "@/features/listings/types";
import type {
  LandingIndex,
  LandingResolution,
  SitemapListing,
  UnavailableListing,
} from "@/features/listings/types/seo";

/**
 * Server-side reads for search-engine pages (STORY-059).
 *
 * R61: a function marked `use cache` is anonymous. It takes everything as
 * arguments and never reads cookies, headers or tokens; anything for a
 * signed-in visitor is fetched per request with `no-store`.
 */
const LANDING_CACHE = { stale: 300, revalidate: 300, expire: 600 };
const SITEMAP_CACHE = { stale: 300, revalidate: 3600, expire: 3600 };

function apiGet<T>(
  path: string,
  query?: Record<string, string | number | boolean | undefined>,
  requestHeaders: Record<string, string> = {}
): Promise<T> {
  return createHttpClient(env.API_BASE_URL).get<T>(path, {
    query,
    cache: "no-store",
    timeoutMs: env.API_TIMEOUT_MS,
    headers: requestHeaders,
  });
}

const feedParams = (query: PublicFeedQuery) => ({
  governorateId: query.governorateId,
  districtId: query.districtId,
  radiusKm: query.districtId ? query.radiusKm : undefined,
  categoryId: query.categoryId,
  individualsOnly: query.individualsOnly ? true : undefined,
  page: query.page,
  pageSize: query.pageSize,
});

export async function getCachedFeed(
  query: PublicFeedQuery,
  lang: WebLang
): Promise<PagedResult<PublicListingSummary>> {
  "use cache";
  cacheLife(LANDING_CACHE);
  return apiGet("/listings", feedParams(query), { "Accept-Language": lang });
}

/**
 * The feed for whoever is asking: cached for guests, per request with the token
 * for members (their blocks and favourites apply). `undefined` when only the
 * browser can renew the session, or the API failed: the client then fetches.
 */
export async function getViewerFeed(
  query: PublicFeedQuery,
  lang: WebLang
): Promise<PagedResult<PublicListingSummary> | undefined> {
  if (env.NEXT_PUBLIC_DEMO_MODE) return discoveryDemo.listFeed(query);
  const token = await getAccessToken();
  if (!token && (await getRefreshToken())) return undefined;
  try {
    if (!token) return await getCachedFeed(query, lang);
    return await apiGet("/listings", feedParams(query), {
      ...clientIpHeaders(await headers()),
      "Accept-Language": lang,
      Authorization: `Bearer ${token}`,
    });
  } catch {
    return undefined;
  }
}

async function getCachedDefaultScope() {
  "use cache";
  cacheLife(LANDING_CACHE);
  const [config, governorates] = await Promise.all([
    apiGet<unknown>("/config/public"),
    apiGet<{ id: string; slug: string }[]>("/geo/active"),
  ]);
  return {
    individualsOnly: normalizePublicConfig(config).individualsOnlyDefault,
    governorateId: governorates.find((g) => g.slug === "alexandria")?.id,
  };
}

/** Page 1 of the scope a first-time visitor sees, for the home page's HTML. */
export async function getDefaultHomeFeed(lang: WebLang) {
  let scope: { individualsOnly: boolean; governorateId?: string };
  try {
    scope = env.NEXT_PUBLIC_DEMO_MODE
      ? { individualsOnly: FALLBACK_PUBLIC_CONFIG.individualsOnlyDefault }
      : await getCachedDefaultScope();
  } catch {
    return undefined;
  }
  const data = await getViewerFeed(
    {
      page: 1,
      pageSize: FEED_PAGE_SIZE,
      individualsOnly: scope.individualsOnly ? true : undefined,
    },
    lang
  );
  return data ? { ...scope, data } : undefined;
}

async function getCachedResolve(
  category: string | undefined,
  district: string | undefined
): Promise<LandingResolution | null> {
  "use cache";
  cacheLife(LANDING_CACHE);
  try {
    return await apiGet<LandingResolution>("/seo/resolve", {
      category,
      district,
    });
  } catch (error) {
    if (isAppError(error) && error.status === 404) return null;
    throw error;
  }
}

/** `null`: unknown or inactive slug. */
export function resolveLanding(
  slugs: LandingSlugs
): Promise<LandingResolution | null> {
  if (env.NEXT_PUBLIC_DEMO_MODE) return Promise.resolve(null);
  return getCachedResolve(slugs.category, slugs.district);
}

export async function getCachedLandingIndex(): Promise<LandingIndex> {
  "use cache";
  cacheLife(LANDING_CACHE);
  return apiGet<LandingIndex>("/seo/landing");
}

export async function getCachedSitemapListings(
  page: number
): Promise<PagedResult<SitemapListing>> {
  "use cache";
  cacheLife(SITEMAP_CACHE);
  return apiGet("/seo/listings", { page, pageSize: SITEMAP_PAGE_SIZE });
}

/**
 * The sold / expired view of a listing the detail endpoint no longer returns.
 * Per request: a member must not be shown sellers they blocked.
 */
export const getUnavailableListing = cache(
  async (id: string, lang: WebLang): Promise<UnavailableListing | null> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) return null;
    const token = await getAccessToken();
    try {
      return await apiGet<UnavailableListing>(
        `/listings/${encodeURIComponent(id)}/unavailable`,
        undefined,
        {
          ...clientIpHeaders(await headers()),
          "Accept-Language": lang,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        }
      );
    } catch {
      return null;
    }
  }
);
