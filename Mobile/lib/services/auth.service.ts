import { callApi } from '@/lib/api/http'
import { saveSession, type AuthSession, type AuthUser } from '@/lib/api/session'
import type { Language } from '@/lib/i18n/language'

export type { AuthUser }
export type AuthResponse = AuthSession

export type UserAccountType = 'Individual' | 'Merchant'

export interface LoginPayload {
  email: string
  password: string
}

export interface RegisterPayload {
  fullName: string
  email: string
  password: string
  phoneNumber: string
  accountType: UserAccountType
  showroomName?: string
  /** The Terms version shown to the person; the server refuses a registration without the current one. */
  acceptedTermsVersion?: string
}

export interface RegisterResponse {
  requiresEmailVerification: boolean
  email: string
  expiresInSeconds: number
  resendCooldownSeconds: number
}

export interface VerifyEmailOtpPayload {
  email: string
  code: string
}

export interface ResendEmailOtpPayload {
  email: string
}

export interface ResendEmailOtpResponse {
  sent: boolean
  cooldownSeconds: number
}

export interface AuthUserProfile {
  id: string
  fullName: string
  email: string
  role: string
  roles: string[]
  phoneNumber?: string | null
  isPhoneVerified?: boolean
  isEmailVerified?: boolean
  hasPassword?: boolean
  /** Social providers linked to the account; absent on older API versions. */
  linkedProviders?: Array<'google' | 'apple'>
  requiresProfileCompletion?: boolean
  accountType?: UserAccountType
  showroomName?: string | null
  isVerifiedMerchant?: boolean
  /** Absolute URL, or a relative `/api/auth/avatars/...` path. */
  avatarUrl?: string | null
  preferredLanguage?: Language
  requiresTermsAcceptance?: boolean
}

export async function login(payload: LoginPayload): Promise<AuthResponse> {
  return callApi<AuthResponse>('/api/auth/login', {
    method: 'POST',
    auth: false,
    body: payload,
  })
}

export async function register(payload: RegisterPayload): Promise<RegisterResponse> {
  return callApi<RegisterResponse>('/api/auth/register', {
    method: 'POST',
    auth: false,
    body: payload,
  })
}

/** Records that the signed-in user accepted this version. Idempotent; `TERMS_VERSION_OUTDATED` when stale. */
export async function acceptTerms(version: string): Promise<AuthUser> {
  return callApi<AuthUser>('/api/auth/terms/accept', {
    method: 'POST',
    body: { version },
  })
}

export async function verifyEmailOtp(payload: VerifyEmailOtpPayload): Promise<AuthResponse> {
  return callApi<AuthResponse>('/api/auth/email-otp/verify', {
    method: 'POST',
    auth: false,
    body: payload,
  })
}

export async function resendEmailOtp(payload: ResendEmailOtpPayload): Promise<ResendEmailOtpResponse> {
  return callApi<ResendEmailOtpResponse>('/api/auth/email-otp/resend', {
    method: 'POST',
    auth: false,
    body: payload,
  })
}

export interface ResetPasswordPayload {
  email: string
  code: string
  newPassword: string
}

export interface ChangePasswordPayload {
  currentPassword: string
  newPassword: string
}

/** Always succeeds for a valid email, whether or not the account exists. */
export async function forgotPassword(payload: { email: string }): Promise<ResendEmailOtpResponse> {
  return callApi<ResendEmailOtpResponse>('/api/auth/password/forgot', {
    method: 'POST',
    auth: false,
    body: payload,
  })
}

/** Returns no tokens: every session is revoked and the user signs in again. */
export async function resetPassword(payload: ResetPasswordPayload): Promise<{ reset: boolean }> {
  return callApi<{ reset: boolean }>('/api/auth/password/reset', {
    method: 'POST',
    auth: false,
    body: payload,
  })
}

/** Signs out other devices and stores the new token pair so this one stays signed in. */
export async function changePassword(payload: ChangePasswordPayload): Promise<AuthResponse> {
  const session = await callApi<AuthResponse>('/api/auth/password/change', {
    method: 'POST',
    body: payload,
  })
  await saveSession(session)
  return session
}

export async function logout(refreshToken?: string): Promise<void> {
  await callApi('/api/auth/logout', {
    method: 'POST',
    body: { refreshToken: refreshToken ?? null },
  })
}

export interface UpdateProfilePayload {
  fullName: string
  phoneNumber: string
  accountType: UserAccountType
  showroomName?: string
}

export async function updateProfile(payload: UpdateProfilePayload): Promise<AuthUser> {
  return callApi<AuthUser>('/api/auth/profile', {
    method: 'PUT',
    body: payload,
  })
}

export async function getMe(): Promise<AuthUserProfile> {
  return callApi<AuthUserProfile>('/api/auth/me')
}

/** Stores the language the server uses for this user's emails and push notifications. */
export async function updateLanguage(language: Language): Promise<AuthUser> {
  return callApi<AuthUser>('/api/auth/language', {
    method: 'PUT',
    body: { language },
  })
}

/** Proof that the person deleting the account is its owner. */
export type DeleteAccountProof =
  | { password: string }
  | { provider: 'google'; idToken: string }
  /** The code lets the server revoke "Sign in with Apple" for this app. */
  | { provider: 'apple'; idToken: string; appleAuthorizationCode?: string }

export async function deleteMyAccount(proof: DeleteAccountProof): Promise<void> {
  await callApi('/api/auth/me', {
    method: 'DELETE',
    body: proof,
  })
}

export interface AvatarUploadAsset {
  uri: string
  name?: string
  type?: string
}

/**
 * Uploads the profile photo (JPEG / PNG / WebP, up to 5 MB) as multipart field `file`.
 * Throws `ApiRequestError` with `FILE_TOO_LARGE` or `INVALID_FILE_TYPE`.
 */
export async function uploadAvatar(file: AvatarUploadAsset): Promise<AuthUser> {
  const formData = new FormData()
  const filePayload = {
    uri: file.uri,
    name: file.name ?? 'avatar.jpg',
    type: file.type ?? 'image/jpeg',
  }
  formData.append('file', filePayload as unknown as Blob)

  return callApi<AuthUser>('/api/auth/me/avatar', {
    method: 'POST',
    body: formData,
    timeoutMs: 30_000,
  })
}

/** Removes the profile photo. Idempotent: succeeds when there is none. */
export async function removeAvatar(): Promise<AuthUser> {
  return callApi<AuthUser>('/api/auth/me/avatar', {
    method: 'DELETE',
  })
}

// ---------------------------------------------------------------------------
// WhatsApp phone verification (STORY-006) — never SMS
// ---------------------------------------------------------------------------

export interface SendWhatsAppOtpResponse {
  expiresInSeconds: number
  resendAfterSeconds: number
}

export interface VerifyWhatsAppOtpResponse {
  isPhoneVerified: boolean
}

/**
 * Sends a 6-digit code to the profile phone over WhatsApp. Throws `ApiRequestError` with
 * `PROFILE_PHONE_REQUIRED`, `PHONE_ALREADY_VERIFIED`, `OTP_RATE_LIMITED` (60 s cooldown,
 * 5 per hour) or `WHATSAPP_OTP_UNAVAILABLE`.
 */
export async function sendWhatsAppOtp(): Promise<SendWhatsAppOtpResponse> {
  return callApi<SendWhatsAppOtpResponse>('/api/auth/whatsapp-otp/send', {
    method: 'POST',
  })
}

/** Throws `ApiRequestError` with `OTP_INVALID_OR_EXPIRED` on a wrong / expired code. */
export async function verifyWhatsAppOtp(code: string): Promise<VerifyWhatsAppOtpResponse> {
  return callApi<VerifyWhatsAppOtpResponse>('/api/auth/whatsapp-otp/verify', {
    method: 'POST',
    body: { code },
  })
}
