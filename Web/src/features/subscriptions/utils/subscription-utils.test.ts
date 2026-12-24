import { describe, expect, it } from "vitest";
import {
  buildPricingLoginUrl,
  getCallbackPhase,
  getPendingKind,
  getPlanName,
  getQuotaPercent,
  hasProofUnderReview,
  isFeaturedNow,
  isLaunchPromoActive,
  isPlanPurchasable,
  isPromoPlan,
  shouldPollSubscription,
  validateProofFile,
} from "@/features/subscriptions/utils/subscription-utils";

const NOW = new Date("2026-12-24T12:00:00Z");

describe("plan helpers", () => {
  it("picks the plan name by language", () => {
    const plan = { nameAr: "توضيب", nameEn: "Tawdeeb" };
    expect(getPlanName(plan, "ar")).toBe("توضيب");
    expect(getPlanName(plan, "en")).toBe("Tawdeeb");
  });

  it("treats starter and zero-priced plans as not purchasable", () => {
    expect(isPlanPurchasable({ code: "starter", monthlyPriceEgp: 0 })).toBe(false);
    expect(isPlanPurchasable({ code: "starter", monthlyPriceEgp: 50 })).toBe(false);
    expect(isPlanPurchasable({ code: "tawdeeb", monthlyPriceEgp: 0 })).toBe(false);
    expect(isPlanPurchasable({ code: "tawdeeb", monthlyPriceEgp: 99 })).toBe(true);
  });
});

describe("launch promo", () => {
  it("is active when enabled with no end date or a future end date", () => {
    expect(
      isLaunchPromoActive({ enabled: true, planCode: "home_refresh", endsAt: null }, NOW)
    ).toBe(true);
    expect(
      isLaunchPromoActive(
        { enabled: true, planCode: "home_refresh", endsAt: "2027-01-01T00:00:00Z" },
        NOW
      )
    ).toBe(true);
  });

  it("is inactive when disabled, expired or missing a plan", () => {
    expect(
      isLaunchPromoActive({ enabled: false, planCode: "home_refresh", endsAt: null }, NOW)
    ).toBe(false);
    expect(
      isLaunchPromoActive(
        { enabled: true, planCode: "home_refresh", endsAt: "2026-12-01T00:00:00Z" },
        NOW
      )
    ).toBe(false);
    expect(isLaunchPromoActive({ enabled: true, planCode: null, endsAt: null }, NOW)).toBe(false);
    expect(isLaunchPromoActive(undefined, NOW)).toBe(false);
  });

  it("badges only the promo plan", () => {
    const promo = { enabled: true, planCode: "home_refresh", endsAt: null };
    expect(isPromoPlan({ code: "home_refresh" }, promo, NOW)).toBe(true);
    expect(isPromoPlan({ code: "tawdeeb" }, promo, NOW)).toBe(false);
  });
});

describe("quota", () => {
  it("returns null for unlimited plans and a clamped percentage otherwise", () => {
    expect(getQuotaPercent(40, null)).toBeNull();
    expect(getQuotaPercent(1, 4)).toBe(25);
    expect(getQuotaPercent(9, 5)).toBe(100);
    expect(getQuotaPercent(0, 0)).toBe(100);
  });
});

describe("pending state", () => {
  const base = {
    subscriptionId: "s1",
    planCode: "tawdeeb",
    paymentMethod: "InstaPay",
    createdAt: "2026-12-24T08:00:00Z",
    manualProofNote: null,
  };

  it("classifies manual pending, manual rejected and online pending", () => {
    expect(getPendingKind(null)).toBeNull();
    expect(getPendingKind({ ...base, manualProofStatus: "Pending" })).toBe("manualPending");
    expect(getPendingKind({ ...base, manualProofStatus: "Rejected" })).toBe("manualRejected");
    expect(getPendingKind({ ...base, manualProofStatus: null })).toBe("online");
  });

  it("flags a proof under review only for a pending manual proof", () => {
    expect(hasProofUnderReview({ pending: { ...base, manualProofStatus: "Pending" } })).toBe(true);
    expect(hasProofUnderReview({ pending: { ...base, manualProofStatus: "Rejected" } })).toBe(false);
    expect(hasProofUnderReview({ pending: null })).toBe(false);
    expect(hasProofUnderReview(undefined)).toBe(false);
  });
});

describe("isFeaturedNow", () => {
  it("requires the flag and a future end date", () => {
    expect(isFeaturedNow({ isFeatured: true, featuredUntil: "2026-12-30T00:00:00Z" }, NOW)).toBe(true);
    expect(isFeaturedNow({ isFeatured: true, featuredUntil: "2026-12-20T00:00:00Z" }, NOW)).toBe(false);
    expect(isFeaturedNow({ isFeatured: false, featuredUntil: "2026-12-30T00:00:00Z" }, NOW)).toBe(false);
    expect(isFeaturedNow({ isFeatured: true, featuredUntil: null }, NOW)).toBe(false);
  });
});

describe("checkout callback phase", () => {
  const id = "3f2504e0-4f89-11d3-9a0c-0305e82c3301";

  it("is missing without an id or when the API says 404", () => {
    expect(getCallbackPhase({ subscriptionId: null, status: undefined, notFound: false, timedOut: false })).toBe("missing");
    expect(getCallbackPhase({ subscriptionId: id, status: undefined, notFound: true, timedOut: false })).toBe("missing");
  });

  it("keeps checking while pending, then times out", () => {
    expect(getCallbackPhase({ subscriptionId: id, status: "PendingPayment", notFound: false, timedOut: false })).toBe("checking");
    expect(getCallbackPhase({ subscriptionId: id, status: undefined, notFound: false, timedOut: false })).toBe("checking");
    expect(getCallbackPhase({ subscriptionId: id, status: "PendingPayment", notFound: false, timedOut: true })).toBe("timeout");
  });

  it("succeeds on Active even after the timeout, and fails on Cancelled/Expired", () => {
    expect(getCallbackPhase({ subscriptionId: id, status: "Active", notFound: false, timedOut: true })).toBe("success");
    expect(getCallbackPhase({ subscriptionId: id, status: "Cancelled", notFound: false, timedOut: false })).toBe("failed");
    expect(getCallbackPhase({ subscriptionId: id, status: "Expired", notFound: false, timedOut: false })).toBe("failed");
  });

  it("polls only while checking", () => {
    expect(shouldPollSubscription("checking")).toBe(true);
    for (const phase of ["missing", "success", "failed", "timeout"] as const) {
      expect(shouldPollSubscription(phase)).toBe(false);
    }
  });
});

describe("validateProofFile", () => {
  it("accepts JPEG/PNG/WebP up to 5 MB", () => {
    expect(validateProofFile({ type: "image/png", size: 1024 })).toBeNull();
    expect(validateProofFile({ type: "image/webp", size: 5 * 1024 * 1024 })).toBeNull();
  });

  it("rejects other types and oversized files", () => {
    expect(validateProofFile({ type: "application/pdf", size: 10 })).toBe("invalidType");
    expect(validateProofFile({ type: "image/jpeg", size: 5 * 1024 * 1024 + 1 })).toBe("tooLarge");
  });
});

describe("buildPricingLoginUrl", () => {
  it("returns a login URL whose redirect is an internal pricing path", () => {
    const url = buildPricingLoginUrl("home_refresh");
    expect(url).toBe("/login?redirect=%2Fpricing%3Fplan%3Dhome_refresh");
    const redirect = new URLSearchParams(url.split("?")[1]).get("redirect");
    expect(redirect).toBe("/pricing?plan=home_refresh");
  });
});
