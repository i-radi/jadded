import { ApiRequestError } from '@/lib/api/http'
import type { TranslationKey } from '@/lib/i18n/en'

/** Every Sprint 7 error code a buyer/seller can hit from Mobile, mapped to a localised message. */
const ERROR_KEYS: Record<string, TranslationKey> = {
  // Plans & checkout
  PAID_PLANS_DISABLED: 'subscription.err.paidPlansDisabled',
  PLAN_NOT_FOUND: 'subscription.err.planNotFound',
  PLAN_NOT_PURCHASABLE: 'subscription.err.planNotPurchasable',
  PAYMENT_PROVIDER_UNAVAILABLE: 'subscription.err.providerUnavailable',
  PAYMENT_FAILED: 'subscription.err.paymentFailed',
  SUBSCRIPTION_NOT_FOUND: 'subscription.err.subscriptionNotFound',
  // Manual proof
  PAYMENT_PROOF_REQUIRED: 'subscription.err.proofRequired',
  DUPLICATE_PAYMENT_REFERENCE: 'subscription.err.duplicateReference',
  PAYMENT_PROOF_ALREADY_PENDING: 'subscription.err.proofAlreadyPending',
  MANUAL_PAYMENT_UNAVAILABLE: 'subscription.err.manualUnavailable',
  PRIVATE_STORAGE_UNCONFIGURED: 'subscription.err.privateStorageUnavailable',
  FILE_TOO_LARGE: 'listings.photos.fileTooLarge',
  INVALID_FILE_TYPE: 'listings.photos.invalidFileType',
  STORAGE_QUOTA_EXCEEDED: 'listings.photos.storageQuotaExceeded',
  // Boost
  BOOST_NOT_AVAILABLE: 'boost.err.notAvailable',
  LISTING_ALREADY_BOOSTED: 'boost.err.alreadyBoosted',
  LISTING_NOT_BOOSTABLE: 'boost.err.notBoostable',
  LISTING_NOT_FOUND: 'discovery.errListingGone',
  LISTING_FORBIDDEN: 'boost.err.forbidden',
  // WhatsApp OTP
  PHONE_VERIFICATION_REQUIRED: 'phoneOtp.err.verificationRequired',
  PROFILE_PHONE_REQUIRED: 'phoneOtp.err.phoneRequired',
  PHONE_ALREADY_VERIFIED: 'phoneOtp.alreadyVerified',
  WHATSAPP_OTP_UNAVAILABLE: 'phoneOtp.err.unavailable',
  OTP_INVALID_OR_EXPIRED: 'auth.otpInvalidOrExpired',
  OTP_RATE_LIMITED: 'auth.otpRateLimited',
  // Generic
  RATE_LIMITED: 'subscription.err.rateLimited',
  VALIDATION_ERROR: 'subscription.err.validation',
  NETWORK_ERROR: 'subscription.err.network',
}

/** `null` when the code is not one this module knows. */
export function subscriptionErrorKey(code: string | null | undefined): TranslationKey | null {
  if (!code) return null
  return ERROR_KEYS[code] ?? null
}

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string

/** Localised text for any thrown value; unknown codes fall back to the generic error. */
export function describeSubscriptionError(err: unknown, t: Translate): string {
  if (err instanceof ApiRequestError) {
    const key = subscriptionErrorKey(err.code)
    return key ? t(key) : t('common.errorGeneric')
  }
  return t('common.errorGeneric')
}

export function errorCodeOf(err: unknown): string | null {
  return err instanceof ApiRequestError ? err.code : null
}
