export interface AdminPlan {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  /** `null` = unlimited. */
  maxActiveListings: number | null;
  listingDurationDays: number;
  monthlyPriceEgp: number;
  priorityWeight: number;
  featuredBoostsPerMonth: number;
  isActive: boolean;
}

/** Body of `PUT /admin/subscriptions/plans/{id}`. */
export type UpdatePlanPayload = Omit<AdminPlan, "id" | "code">;

/** `GET` / `PUT /admin/feature-flags` */
export interface FeatureFlags {
  launchPromoEnabled: boolean;
  launchPromoPlanCode: string;
  launchPromoEndsAt: string | null;
  singleBoostPriceEgp: number;
  requireWhatsAppOtpOnFirstListing: boolean;
  paidPlansEnabled: boolean;
  individualsOnlyDefault: boolean;
  freeLimitIndividual: number;
  freeLimitMerchant: number;
  freeDurationDays: number;
  /** Store settings for the mobile app; `""` clears. */
  minVersionIos?: string | null;
  minVersionAndroid?: string | null;
  storeUrlIos?: string | null;
  storeUrlAndroid?: string | null;
  videoMaxSeconds?: number;
  videoMaxMb?: number;
}
