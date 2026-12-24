import { describe, expect, it } from "vitest";
import {
  isBoostActive,
  isPastExpiry,
  isQuotaExhausted,
  resolveDisplayStatus,
  resolveFeaturedUntil,
} from "@/features/listings/utils/seller-utils";

const NOW = new Date("2026-12-24T12:00:00Z");
const FUTURE = "2026-12-31T12:00:00Z";
const PAST = "2026-12-20T12:00:00Z";

describe("isQuotaExhausted", () => {
  it("is true only for a finite quota with no slots left", () => {
    expect(isQuotaExhausted({ remainingSlots: 0 })).toBe(true);
    expect(isQuotaExhausted({ remainingSlots: -1 })).toBe(true);
    expect(isQuotaExhausted({ remainingSlots: 3 })).toBe(false);
    expect(isQuotaExhausted({ remainingSlots: null })).toBe(false);
    expect(isQuotaExhausted(undefined)).toBe(false);
  });
});

describe("isBoostActive", () => {
  it("is true only for a future date", () => {
    expect(isBoostActive(FUTURE, NOW)).toBe(true);
    expect(isBoostActive(PAST, NOW)).toBe(false);
    expect(isBoostActive(null, NOW)).toBe(false);
    expect(isBoostActive("garbage", NOW)).toBe(false);
  });
});

describe("resolveFeaturedUntil", () => {
  it("prefers a boost made in this session", () => {
    expect(resolveFeaturedUntil({ id: "a" }, { a: FUTURE }, NOW)).toBe(FUTURE);
  });

  it("falls back to the list payload when it is still featured", () => {
    expect(
      resolveFeaturedUntil({ id: "a", isFeatured: true, featuredUntil: FUTURE }, {}, NOW)
    ).toBe(FUTURE);
  });

  it("returns null for expired or missing boosts", () => {
    expect(resolveFeaturedUntil({ id: "a" }, {}, NOW)).toBeNull();
    expect(resolveFeaturedUntil({ id: "a" }, { a: PAST }, NOW)).toBeNull();
    expect(
      resolveFeaturedUntil({ id: "a", isFeatured: true, featuredUntil: PAST }, {}, NOW)
    ).toBeNull();
    expect(
      resolveFeaturedUntil({ id: "a", isFeatured: false, featuredUntil: FUTURE }, {}, NOW)
    ).toBeNull();
  });
});

describe("expiry display", () => {
  it("shows an Approved listing past its expiry as Expired", () => {
    expect(resolveDisplayStatus({ status: "Approved", expiresAt: PAST }, NOW)).toBe("Expired");
    expect(resolveDisplayStatus({ status: "Approved", expiresAt: FUTURE }, NOW)).toBe("Approved");
    expect(resolveDisplayStatus({ status: "Approved", expiresAt: null }, NOW)).toBe("Approved");
    expect(resolveDisplayStatus({ status: "Sold", expiresAt: PAST }, NOW)).toBe("Sold");
    expect(isPastExpiry(undefined, NOW)).toBe(false);
  });
});
