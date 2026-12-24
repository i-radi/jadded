export type ManualPaymentMethod = "InstaPay" | "VodafoneCash";
export type SubscriptionSource = "Subscription" | "LaunchPromo" | "Free";
export type ManualProofStatus = "Pending" | "Rejected";

export interface SubscriptionPlan {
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
}

export interface LaunchPromo {
  enabled: boolean;
  planCode: string | null;
  endsAt: string | null;
}

export interface PlansResponse {
  plans: SubscriptionPlan[];
  launchPromo: LaunchPromo;
  singleBoostPriceEgp: number;
}

export interface ManualPaymentOptions {
  methods: ManualPaymentMethod[];
  instaPayAddress: string;
  instaPayBeneficiary: string;
  vodafoneCashNumber: string;
  reviewSlaTextAr: string;
  reviewSlaTextEn: string;
}

export interface PaymentOptions {
  /** Configured online providers, e.g. "Paymob" | "Kashier". */
  onlineProviders: string[];
  manual: ManualPaymentOptions;
}

export interface MySubscriptionPlan {
  code: string;
  nameAr: string;
  nameEn: string;
  maxActiveListings: number | null;
  listingDurationDays: number;
  priorityWeight: number;
  featuredBoostsPerMonth: number;
}

export interface PendingSubscription {
  subscriptionId: string;
  planCode: string;
  paymentMethod: string;
  createdAt: string;
  manualProofStatus: ManualProofStatus | null;
  manualProofNote: string | null;
}

export interface SubscriptionListingStats {
  id: string;
  title: string;
  status: string;
  coverPhotoUrl: string | null;
  viewCount: number;
  phoneClickCount: number;
  whatsAppClickCount: number;
  isFeatured: boolean;
  featuredUntil: string | null;
  expiresAt: string | null;
}

export interface MySubscription {
  plan: MySubscriptionPlan;
  source: SubscriptionSource;
  subscriptionId: string | null;
  startsAt: string | null;
  endsAt: string | null;
  usedSlots: number;
  /** `null` = unlimited. */
  maxSlots: number | null;
  remainingSlots: number | null;
  boostsRemaining: number;
  pending: PendingSubscription | null;
  analyticsEnabled: boolean;
  listings: SubscriptionListingStats[];
}

/** `GET /subscriptions/{id}` — polled after online checkout. */
export interface SubscriptionStatus {
  id: string;
  planCode: string;
  /** "PendingPayment" | "Active" | "Cancelled" | "Expired". */
  status: string;
  paymentMethod: string;
  startsAt: string | null;
  endsAt: string | null;
}

export interface CheckoutResponse {
  subscriptionId: string;
  provider: string;
  checkoutUrl: string;
}

export interface ProofScreenshot {
  storageKey: string;
  url: string;
}

export interface SubmitManualProofPayload {
  planCode: string;
  method: ManualPaymentMethod;
  referenceNumber: string;
  screenshotStorageKey: string;
  screenshotUrl: string;
}

export interface ManualProofResponse {
  proofId: string;
  subscriptionId: string;
  status: "Pending";
  amountEgp: number;
}
