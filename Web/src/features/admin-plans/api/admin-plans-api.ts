import { env } from "@/config/env";
import { apiClient } from "@/lib/api/http-client";
import type {
  AdminPlan,
  FeatureFlags,
  UpdatePlanPayload,
} from "@/features/admin-plans/types";

let demoPlans: AdminPlan[] = [
  {
    id: "plan-starter",
    code: "starter",
    nameAr: "البداية",
    nameEn: "Starter",
    maxActiveListings: 3,
    listingDurationDays: 30,
    monthlyPriceEgp: 0,
    priorityWeight: 0,
    featuredBoostsPerMonth: 0,
    isActive: true,
  },
  {
    id: "plan-tawdeeb",
    code: "tawdeeb",
    nameAr: "توضيب",
    nameEn: "Tawdeeb",
    maxActiveListings: 10,
    listingDurationDays: 45,
    monthlyPriceEgp: 99,
    priorityWeight: 1,
    featuredBoostsPerMonth: 1,
    isActive: true,
  },
  {
    id: "plan-home-refresh",
    code: "home_refresh",
    nameAr: "تجديد البيت",
    nameEn: "Home Refresh",
    maxActiveListings: 25,
    listingDurationDays: 60,
    monthlyPriceEgp: 199,
    priorityWeight: 2,
    featuredBoostsPerMonth: 3,
    isActive: true,
  },
  {
    id: "plan-super-bayt",
    code: "super_bayt",
    nameAr: "سوبر بيت",
    nameEn: "Super Bayt",
    maxActiveListings: null,
    listingDurationDays: 90,
    monthlyPriceEgp: 399,
    priorityWeight: 3,
    featuredBoostsPerMonth: 8,
    isActive: true,
  },
];

let demoFlags: FeatureFlags = {
  launchPromoEnabled: true,
  launchPromoPlanCode: "home_refresh",
  launchPromoEndsAt: null,
  singleBoostPriceEgp: 50,
  requireWhatsAppOtpOnFirstListing: false,
  paidPlansEnabled: false,
  individualsOnlyDefault: false,
  freeLimitIndividual: 5,
  freeLimitMerchant: 3,
  freeDurationDays: 30,
};

export const adminPlansApi = {
  /** All plans, including inactive ones. */
  listPlans: async (): Promise<AdminPlan[]> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) return demoPlans;
    return apiClient.get<AdminPlan[]>("/admin/subscriptions/plans");
  },

  updatePlan: async (id: string, body: UpdatePlanPayload): Promise<void> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoPlans = demoPlans.map((plan) =>
        plan.id === id ? { ...plan, ...body } : plan
      );
      return;
    }
    await apiClient.put<unknown>(
      `/admin/subscriptions/plans/${encodeURIComponent(id)}`,
      body
    );
  },

  getFeatureFlags: async (): Promise<FeatureFlags> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) return demoFlags;
    return apiClient.get<FeatureFlags>("/admin/feature-flags");
  },

  updateFeatureFlags: async (body: FeatureFlags): Promise<void> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoFlags = body;
      return;
    }
    await apiClient.put<unknown>("/admin/feature-flags", body);
  },
};
