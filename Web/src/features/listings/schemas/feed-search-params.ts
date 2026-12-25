import {
  parseAsBoolean,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
} from "nuqs/server";
import type {
  FeedRadiusKm,
  ListingCondition,
  PublicFeedQuery,
} from "@/features/listings/types";

export const FEED_PAGE_SIZE = 20;
export const FEED_SEARCH_MAX_LENGTH = 100;

export const LISTING_CONDITIONS = [
  "NewSealed",
  "LikeNew",
  "UsedGood",
  "NeedsMaintenance",
] as const satisfies readonly ListingCondition[];

/** URL values of the radius filter. `all` = full governorate. */
export const FEED_RADIUS_PARAM_VALUES = ["0", "10", "25", "all"] as const;
export type FeedRadiusParam = (typeof FEED_RADIUS_PARAM_VALUES)[number];

/** `nearest` is the API's default and is never sent or kept in the URL. */
export const FEED_SORT_VALUES = [
  "nearest",
  "newest",
  "price_asc",
  "price_desc",
] as const;
export type FeedSort = (typeof FEED_SORT_VALUES)[number];

/**
 * nuqs parsers for the discovery feed URL state (`/?individuals=true&category=...`).
 * Invalid values parse to `null` (or the default) instead of reaching the API.
 */
export const feedSearchParams = {
  /** No default: `?individuals=false` is an explicit "off" and must stay in the URL. */
  individuals: parseAsBoolean,
  category: parseAsString,
  condition: parseAsStringLiteral(LISTING_CONDITIONS),
  minPrice: parseAsInteger,
  maxPrice: parseAsInteger,
  radius: parseAsStringLiteral(FEED_RADIUS_PARAM_VALUES),
  sort: parseAsStringLiteral(FEED_SORT_VALUES),
  hasVideo: parseAsBoolean,
  q: parseAsString.withDefault(""),
  page: parseAsInteger.withDefault(1),
};

export interface FeedFilterState {
  individuals: boolean;
  category: string | null;
  condition: ListingCondition | null;
  minPrice: number | null;
  maxPrice: number | null;
  radius: FeedRadiusParam | null;
  sort: FeedSort | null;
  hasVideo: boolean | null;
  q: string;
  page: number;
}

/**
 * R6: an explicit URL value wins, then the choice remembered on this device,
 * then the server default.
 */
export function resolveIndividualsOnly(
  urlValue: boolean | null,
  storedChoice: boolean | null,
  serverDefault: boolean
): boolean {
  return urlValue ?? storedChoice ?? serverDefault;
}

/** Buyer location preference (persisted geo selector state). */
export interface FeedGeoScope {
  governorateId: string | null;
  districtId: string | null;
  radiusKm: FeedRadiusKm | null;
}

/**
 * Radius actually applied to the feed: the URL filter wins, otherwise the
 * radius saved with the geo selector. Always `null` (full governorate) when
 * no district is chosen, because the API ignores it in that case.
 */
export function resolveFeedRadius(
  radiusParam: FeedRadiusParam | null,
  geo: FeedGeoScope
): FeedRadiusKm | null {
  if (!geo.districtId) return null;
  if (radiusParam === null) return geo.radiusKm;
  if (radiusParam === "all") return null;
  return Number(radiusParam) as FeedRadiusKm;
}

export function radiusToParam(radius: FeedRadiusKm | null): FeedRadiusParam {
  return radius === null ? "all" : (String(radius) as FeedRadiusParam);
}

function sanitizePrice(value: number | null): number | undefined {
  if (value === null || !Number.isFinite(value) || value < 0) return undefined;
  return value;
}

/**
 * Maps URL filter state + geo scope onto the frozen `GET /api/listings`
 * query contract, dropping anything the API would reject with 422.
 */
export function buildFeedQuery(
  filters: FeedFilterState,
  geo: FeedGeoScope
): PublicFeedQuery {
  let minPrice = sanitizePrice(filters.minPrice);
  let maxPrice = sanitizePrice(filters.maxPrice);
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    [minPrice, maxPrice] = [maxPrice, minPrice];
  }

  const search = filters.q.trim().slice(0, FEED_SEARCH_MAX_LENGTH);
  const radius = resolveFeedRadius(filters.radius, geo);

  return {
    governorateId: geo.governorateId ?? undefined,
    districtId: geo.districtId ?? undefined,
    radiusKm: radius ?? undefined,
    categoryId: filters.category?.trim() || undefined,
    condition: filters.condition ?? undefined,
    minPrice,
    maxPrice,
    individualsOnly: filters.individuals ? true : undefined,
    search: search || undefined,
    hasVideo: filters.hasVideo ? true : undefined,
    sort: filters.sort && filters.sort !== "nearest" ? filters.sort : undefined,
    page: Number.isFinite(filters.page) && filters.page >= 1 ? filters.page : 1,
    pageSize: FEED_PAGE_SIZE,
  };
}

export function countActiveFeedFilters(filters: FeedFilterState): number {
  return [
    filters.individuals,
    filters.category !== null,
    filters.condition !== null,
    filters.minPrice !== null,
    filters.maxPrice !== null,
    filters.radius !== null,
    filters.hasVideo === true,
    filters.q.trim().length > 0,
  ].filter(Boolean).length;
}
