import { beforeEach, describe, expect, it, vi } from "vitest";

const getMock = vi.fn();
const putMock = vi.fn();

vi.mock("@/lib/api/http-client", () => ({
  apiClient: {
    get: (...args: unknown[]) => getMock(...args),
    post: vi.fn(),
    put: (...args: unknown[]) => putMock(...args),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("@/config/env", () => ({
  env: { NEXT_PUBLIC_DEMO_MODE: false },
}));

import { adminPlansApi } from "@/features/admin-plans/api/admin-plans-api";

describe("adminPlansApi", () => {
  beforeEach(() => {
    getMock.mockReset().mockResolvedValue([]);
    putMock.mockReset().mockResolvedValue(undefined);
  });

  it("lists all plans and reads feature flags", async () => {
    await adminPlansApi.listPlans();
    await adminPlansApi.getFeatureFlags();
    expect(getMock.mock.calls.map((call) => call[0])).toEqual([
      "/admin/subscriptions/plans",
      "/admin/feature-flags",
    ]);
  });

  it("updates a plan by id, keeping null for unlimited listings", async () => {
    const body = {
      nameAr: "سوبر بيت",
      nameEn: "Super Bayt",
      maxActiveListings: null,
      listingDurationDays: 90,
      monthlyPriceEgp: 399,
      priorityWeight: 3,
      featuredBoostsPerMonth: 8,
      isActive: true,
    };
    await adminPlansApi.updatePlan("plan-1", body);
    expect(putMock).toHaveBeenCalledWith(
      "/admin/subscriptions/plans/plan-1",
      body
    );
  });

  it("saves feature flags", async () => {
    const flags = {
      launchPromoEnabled: true,
      launchPromoPlanCode: "home_refresh",
      launchPromoEndsAt: null,
      singleBoostPriceEgp: 50,
      requireWhatsAppOtpOnFirstListing: true,
      paidPlansEnabled: false,
      individualsOnlyDefault: false,
      freeLimitIndividual: 5,
      freeLimitMerchant: 3,
      freeDurationDays: 30,
    };
    await adminPlansApi.updateFeatureFlags(flags);
    expect(putMock).toHaveBeenCalledWith("/admin/feature-flags", flags);
  });
});
