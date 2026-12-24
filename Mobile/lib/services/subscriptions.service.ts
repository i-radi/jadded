import { callApi } from '@/lib/api/http'
import type { ListingStatus, UploadMediaAsset } from '@/lib/services/listings.service'

// ---------------------------------------------------------------------------
// Sprint 7: subscription plans, checkout, manual proof, analytics, boosts
// (STORY-025, 026, 027, 028)
// ---------------------------------------------------------------------------

export const STARTER_PLAN_CODE = 'starter'

export type OnlinePaymentProvider = 'Paymob' | 'Kashier'
export type ManualPaymentMethod = 'InstaPay' | 'VodafoneCash'
export type SubscriptionSource = 'Subscription' | 'LaunchPromo' | 'Free'
export type SubscriptionStatus = 'PendingPayment' | 'Active' | 'Expired' | 'Cancelled'
export type ManualProofStatus = 'Pending' | 'Approved' | 'Rejected'

export interface SubscriptionPlan {
  id: string
  code: string
  nameAr: string
  nameEn: string
  /** `null` = unlimited. */
  maxActiveListings: number | null
  listingDurationDays: number
  monthlyPriceEgp: number
  priorityWeight: number
  featuredBoostsPerMonth: number
}

export interface LaunchPromo {
  enabled: boolean
  planCode: string | null
  endsAt: string | null
}

export interface SubscriptionPlansResponse {
  plans: SubscriptionPlan[]
  launchPromo: LaunchPromo
  singleBoostPriceEgp: number
}

export interface ManualPaymentOptions {
  methods: ManualPaymentMethod[]
  instaPayAddress: string | null
  instaPayBeneficiary: string | null
  vodafoneCashNumber: string | null
  reviewSlaTextAr: string | null
  reviewSlaTextEn: string | null
}

export interface PaymentOptions {
  onlineProviders: OnlinePaymentProvider[]
  manual: ManualPaymentOptions
}

export interface MySubscriptionPlan {
  code: string
  nameAr: string
  nameEn: string
  maxActiveListings: number | null
  listingDurationDays: number
  priorityWeight: number
  featuredBoostsPerMonth: number
}

export interface PendingSubscription {
  subscriptionId: string
  planCode: string
  paymentMethod: string
  createdAt: string
  manualProofStatus: 'Pending' | 'Rejected' | null
  manualProofNote: string | null
}

export interface SubscriptionListingAnalytics {
  id: string
  title: string
  status: ListingStatus
  coverPhotoUrl: string | null
  viewCount: number
  phoneClickCount: number
  whatsAppClickCount: number
  isFeatured: boolean
  featuredUntil: string | null
  expiresAt: string | null
}

export interface MySubscription {
  plan: MySubscriptionPlan
  source: SubscriptionSource
  subscriptionId: string | null
  startsAt: string | null
  endsAt: string | null
  usedSlots: number
  /** `null` = unlimited. */
  maxSlots: number | null
  remainingSlots: number | null
  boostsRemaining: number
  pending: PendingSubscription | null
  /** `false` on the free `starter` plan: the three counters come back as 0 and must be shown locked. */
  analyticsEnabled: boolean
  listings: SubscriptionListingAnalytics[]
}

export interface SubscriptionStatusResponse {
  id: string
  planCode: string
  status: SubscriptionStatus
  paymentMethod: string
  startsAt: string | null
  endsAt: string | null
}

export interface CheckoutResponse {
  subscriptionId: string
  provider: OnlinePaymentProvider
  checkoutUrl: string
}

export interface PaymentProofScreenshot {
  storageKey: string
  url: string
}

export interface SubmitManualProofPayload {
  planCode: string
  method: ManualPaymentMethod
  referenceNumber: string
  screenshotStorageKey: string
  screenshotUrl: string
}

export interface SubmitManualProofResponse {
  proofId: string
  subscriptionId: string
  status: ManualProofStatus
  amountEgp: number
}

export interface BoostListingResponse {
  listingId: string
  isFeatured: boolean
  featuredUntil: string
  boostsRemaining: number
}

/** Public: active plans ordered by price, plus the Launch Promo state. */
export async function getSubscriptionPlans(): Promise<SubscriptionPlansResponse> {
  return callApi<SubscriptionPlansResponse>('/api/subscriptions/plans', {
    method: 'GET',
    auth: false,
  })
}

/** Online providers that are configured and manual methods that have receiver details. */
export async function getPaymentOptions(): Promise<PaymentOptions> {
  return callApi<PaymentOptions>('/api/subscriptions/payment-options', {
    method: 'GET',
  })
}

export async function getMySubscription(): Promise<MySubscription> {
  return callApi<MySubscription>('/api/subscriptions/me', {
    method: 'GET',
  })
}

/** Own subscriptions only; anything else answers 404 `SUBSCRIPTION_NOT_FOUND`. */
export async function getSubscriptionStatus(subscriptionId: string): Promise<SubscriptionStatusResponse> {
  return callApi<SubscriptionStatusResponse>(`/api/subscriptions/${subscriptionId}`, {
    method: 'GET',
  })
}

/**
 * Creates a `PendingPayment` subscription and returns the provider's hosted checkout URL.
 * Throws `ApiRequestError` with `PLAN_NOT_FOUND`, `PLAN_NOT_PURCHASABLE`,
 * `PAYMENT_PROVIDER_UNAVAILABLE` or `PAYMENT_FAILED`.
 */
export async function startCheckout(planCode: string, provider: OnlinePaymentProvider): Promise<CheckoutResponse> {
  return callApi<CheckoutResponse>('/api/subscriptions/checkout', {
    method: 'POST',
    body: { planCode, provider },
  })
}

/** Single-image multipart upload (JPEG/PNG/WebP, 5 MB max) of the transfer screenshot. */
export async function uploadPaymentProofScreenshot(asset: UploadMediaAsset): Promise<PaymentProofScreenshot> {
  const formData = new FormData()
  const filePayload = {
    uri: asset.uri,
    name: asset.name ?? 'payment-proof.jpg',
    type: asset.type ?? 'image/jpeg',
  }
  formData.append('file', filePayload as unknown as Blob)

  return callApi<PaymentProofScreenshot>('/api/subscriptions/manual-proof/screenshot', {
    method: 'POST',
    body: formData,
    timeoutMs: 30_000,
  })
}

/**
 * Throws `ApiRequestError` with `PAYMENT_PROOF_REQUIRED`, `DUPLICATE_PAYMENT_REFERENCE`,
 * `PAYMENT_PROOF_ALREADY_PENDING`, `PLAN_NOT_FOUND`, `PLAN_NOT_PURCHASABLE` or
 * `MANUAL_PAYMENT_UNAVAILABLE`. The amount is always the plan price, set by the server.
 */
export async function submitManualProof(payload: SubmitManualProofPayload): Promise<SubmitManualProofResponse> {
  return callApi<SubmitManualProofResponse>('/api/subscriptions/manual-proof', {
    method: 'POST',
    body: { ...payload, referenceNumber: payload.referenceNumber.trim() },
  })
}

/**
 * Features an Approved listing for 7 days using one of the plan's monthly boosts.
 * Throws `ApiRequestError` with `BOOST_NOT_AVAILABLE`, `LISTING_ALREADY_BOOSTED`,
 * `LISTING_NOT_BOOSTABLE`, `LISTING_NOT_FOUND` or `LISTING_FORBIDDEN`.
 */
export async function boostListing(listingId: string): Promise<BoostListingResponse> {
  return callApi<BoostListingResponse>(`/api/listings/${listingId}/boost`, {
    method: 'POST',
  })
}

export type CheckoutPollOutcome = 'active' | 'failed' | 'timeout' | 'aborted'

export interface PollSubscriptionOptions {
  intervalMs?: number
  maxAttempts?: number
  /** Return `true` to stop early (screen unmounted, user left). */
  isCancelled?: () => boolean
  sleep?: (ms: number) => Promise<void>
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Polls `GET /api/subscriptions/{id}` after the user comes back from the provider's page.
 * `active` once the webhook has activated it, `failed` when it was cancelled / expired,
 * `timeout` when it is still pending after the last attempt. Transient request errors are
 * retried until the attempts run out.
 */
export async function pollSubscriptionUntilActive(
  subscriptionId: string,
  options: PollSubscriptionOptions = {},
): Promise<CheckoutPollOutcome> {
  const intervalMs = options.intervalMs ?? 3_000
  const maxAttempts = options.maxAttempts ?? 20
  const sleep = options.sleep ?? defaultSleep

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (options.isCancelled?.()) return 'aborted'
    try {
      const current = await getSubscriptionStatus(subscriptionId)
      if (current.status === 'Active') return 'active'
      if (current.status === 'Cancelled' || current.status === 'Expired') return 'failed'
    } catch {
      // Keep polling: a dropped request right after returning from the browser is common.
    }
    if (attempt < maxAttempts - 1) await sleep(intervalMs)
  }
  return options.isCancelled?.() ? 'aborted' : 'timeout'
}

/** Localised plan name straight from the API payload. */
export function planDisplayName(plan: { nameAr: string; nameEn: string }, lang: 'en' | 'ar'): string {
  return lang === 'ar' ? plan.nameAr || plan.nameEn : plan.nameEn || plan.nameAr
}

/** A plan can be bought when it is not the free starter plan and has a price. */
export function isPlanPurchasable(plan: Pick<SubscriptionPlan, 'code' | 'monthlyPriceEgp'>): boolean {
  return plan.code !== STARTER_PLAN_CODE && plan.monthlyPriceEgp > 0
}
