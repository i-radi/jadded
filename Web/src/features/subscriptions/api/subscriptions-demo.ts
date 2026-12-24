import type {
  MySubscription,
  PaymentOptions,
  PlansResponse,
} from "@/features/subscriptions/types";

/** Static demo data used when NEXT_PUBLIC_DEMO_MODE is on (no backend). */
export const DEMO_PLANS: PlansResponse = {
  plans: [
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
    },
  ],
  launchPromo: { enabled: true, planCode: "home_refresh", endsAt: null },
  singleBoostPriceEgp: 50,
};

export const DEMO_PAYMENT_OPTIONS: PaymentOptions = {
  onlineProviders: ["Paymob"],
  manual: {
    methods: ["InstaPay", "VodafoneCash"],
    instaPayAddress: "jadded@instapay",
    instaPayBeneficiary: "Jadded Marketplace",
    vodafoneCashNumber: "01000000000",
    reviewSlaTextAr: "خلال ٢–١٢ ساعة",
    reviewSlaTextEn: "Within 2–12 hours",
  },
};

export const DEMO_MY_SUBSCRIPTION: MySubscription = {
  plan: {
    code: "home_refresh",
    nameAr: "تجديد البيت",
    nameEn: "Home Refresh",
    maxActiveListings: 25,
    listingDurationDays: 60,
    priorityWeight: 2,
    featuredBoostsPerMonth: 3,
  },
  source: "LaunchPromo",
  subscriptionId: null,
  startsAt: null,
  endsAt: null,
  usedSlots: 1,
  maxSlots: 25,
  remainingSlots: 24,
  boostsRemaining: 0,
  pending: null,
  analyticsEnabled: true,
  listings: [
    {
      id: "lst-demo-1",
      title: "ثلاجة سامسونج ديجيتال 450 لتر",
      status: "Approved",
      coverPhotoUrl: null,
      viewCount: 128,
      phoneClickCount: 9,
      whatsAppClickCount: 14,
      isFeatured: false,
      featuredUntil: null,
      expiresAt: "2027-01-18T10:00:00Z",
    },
  ],
};
