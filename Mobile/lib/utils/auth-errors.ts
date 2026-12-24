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
  PHONE_ALREADY_IN_USE: 'auth.err.phoneInUse',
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
