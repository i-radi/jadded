/** True when the seller has a finite quota and no slot left. */
export function isQuotaExhausted(
  quota: { remainingSlots: number | null } | null | undefined
): boolean {
  if (!quota) return false;
  return quota.remainingSlots !== null && quota.remainingSlots <= 0;
}

/** True while a boost is still running. */
export function isBoostActive(
  featuredUntil: string | null | undefined,
  now: Date = new Date()
): boolean {
  if (!featuredUntil) return false;
  const until = Date.parse(featuredUntil);
  return !Number.isNaN(until) && until > now.getTime();
}

/**
 * Resolves the "featured until" date to show on a seller's listing card:
 * a boost made in this session wins over the (possibly stale) list payload.
 */
export function resolveFeaturedUntil(
  item: { id: string; isFeatured?: boolean; featuredUntil?: string | null },
  sessionBoosts: Record<string, string>,
  now: Date = new Date()
): string | null {
  const sessionValue = sessionBoosts[item.id];
  if (isBoostActive(sessionValue, now)) return sessionValue ?? null;
  if (item.isFeatured && isBoostActive(item.featuredUntil, now)) {
    return item.featuredUntil ?? null;
  }
  return null;
}

/** True once an expiry date is in the past. */
export function isPastExpiry(
  expiresAt: string | null | undefined,
  now: Date = new Date()
): boolean {
  if (!expiresAt) return false;
  const until = Date.parse(expiresAt);
  return !Number.isNaN(until) && until <= now.getTime();
}

/** An Approved listing past its expiry shows as Expired, even before the job runs. */
export function resolveDisplayStatus<TStatus extends string>(
  item: { status: TStatus; expiresAt?: string | null },
  now: Date = new Date()
): TStatus | "Expired" {
  return item.status === "Approved" && isPastExpiry(item.expiresAt, now)
    ? "Expired"
    : item.status;
}
