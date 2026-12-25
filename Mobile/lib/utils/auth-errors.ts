import { ApiRequestError } from '@/lib/api/http'
import type { TranslationKey } from '@/lib/i18n/en'

const ERROR_KEYS: Record<string, TranslationKey> = {
  OTP_INVALID_OR_EXPIRED: 'auth.otpInvalidOrExpired',
  OTP_RATE_LIMITED: 'auth.otpRateLimited',
  RATE_LIMITED: 'auth.otpRateLimited',
  PASSWORD_CURRENT_INVALID: 'auth.err.passwordCurrentInvalid',
  PASSWORD_NOT_SET: 'auth.err.passwordNotSet',
  PASSWORD_SAME_AS_CURRENT: 'auth.err.passwordSameAsCurrent',
  NETWORK_ERROR: 'auth.err.network',
  INVALID_CREDENTIALS: 'error.invalidCredentials',
  EMAIL_ALREADY_EXISTS: 'error.emailExists',
  EMAIL_VERIFICATION_REQUIRED: 'error.emailUnverified',
  USER_BANNED: 'auth.userBanned',
  ACCOUNT_INACTIVE: 'error.accountInactive',
  INVALID_PHONE_NUMBER: 'auth.phoneInvalid',
  SHOWROOM_NAME_REQUIRED: 'error.showroomRequired',
  VALIDATION_ERROR: 'error.validation',
  TOO_MANY_REQUESTS: 'auth.otpRateLimited',
  OAUTH_TOKEN_INVALID: 'auth.oauthTokenInvalid',
  OAUTH_PROVIDER_UNCONFIGURED: 'auth.oauthProviderUnconfigured',
  OAUTH_EMAIL_UNVERIFIED: 'auth.oauthEmailUnverified',
  SOCIAL_LOGIN_NOT_ALLOWED_FOR_ADMIN: 'auth.socialAdminBlocked',
  LISTING_NOT_FOUND: 'discovery.errListingGone',
  LISTING_NOT_EDITABLE: 'listings.create.errNotEditable',
  LISTING_NOT_MARKABLE_SOLD: 'error.listingStale',
  LISTING_UNDER_REVIEW_CANNOT_DELETE: 'error.listingUnderReview',
  STORAGE_QUOTA_EXCEEDED: 'listings.photos.storageQuotaExceeded',
  FILE_TOO_LARGE: 'listings.photos.fileTooLarge',
  INVALID_FILE_TYPE: 'listings.photos.invalidFileType',
  USER_BLOCKED: 'detail.errContactUnavailable',
  SELLER_BLOCKED_BY_YOU: 'block.err.blockedByYou',
  CANNOT_BLOCK_SELF: 'block.err.self',
  CANNOT_BLOCK_ADMIN: 'block.err.admin',
  BLOCK_LIMIT_REACHED: 'block.err.limit',
  USER_NOT_FOUND: 'block.err.userNotFound',
  PHONE_ALREADY_IN_USE: 'auth.err.phoneInUse',
  TERMS_ACCEPTANCE_REQUIRED: 'legal.err.acceptanceRequired',
  TERMS_VERSION_OUTDATED: 'legal.err.versionOutdated',
  VIDEO_TOO_LARGE: 'video.err.tooLarge',
  VIDEO_TYPE_NOT_ALLOWED: 'video.err.type',
  VIDEO_UNREADABLE: 'video.err.unreadable',
  VIDEO_TOO_LONG: 'video.err.tooLong',
  VIDEO_NOT_FOUND: 'video.err.notFound',
  VIDEO_UPLOAD_LIMIT: 'video.err.limit',
  VIDEO_UPLOAD_BUSY: 'video.err.busy',
  VIDEO_NOT_ALLOWED_FOR_CATEGORY: 'video.err.category',
  PRIVATE_STORAGE_UNCONFIGURED: 'video.err.unavailable',
  REAUTH_REQUIRED: 'account.delete.err.reauthRequired',
  REAUTH_FAILED: 'account.delete.err.reauthFailed',
  ADMIN_SELF_DELETE_NOT_ALLOWED: 'account.delete.err.adminNotAllowed',
}

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string

/** Localised text for password-flow failures; unknown codes fall back to the generic error. */
export function describeAuthError(err: unknown, t: Translate): string {
  if (err instanceof ApiRequestError && err.code === 'TOO_MANY_ATTEMPTS') {
    return err.retryAfterSeconds
      ? t('auth.err.tooManyAttempts', { minutes: Math.ceil(err.retryAfterSeconds / 60) })
      : t('auth.err.tooManyAttemptsLater')
  }
  const key = err instanceof ApiRequestError ? ERROR_KEYS[err.code] : undefined
  return t(key ?? 'common.errorGeneric')
}

/** The same mapping for any screen: API messages are English only, so they are never shown raw. */
export const describeApiError = describeAuthError

