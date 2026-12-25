export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  pageSize: number;
  total?: number;
  totalCount: number;
  totalPages: number;
}

export interface ApiErrorDetail {
  code?: string;
  message?: string;
  details?: Record<string, string[] | string>;
  fieldCodes?: Record<string, string[]>;
}

export type ApiEnvelope<T> =
  | { success: true; data: T }
  | { success: false; error: ApiErrorDetail };

export type UserAccountType = "Individual" | "Merchant";

export type PreferredLanguage = "ar" | "en";

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role?: string;
  roles: string[];
  phoneNumber?: string | null;
  isPhoneVerified?: boolean;
  isEmailVerified?: boolean;
  requiresProfileCompletion?: boolean;
  accountType?: UserAccountType;
  showroomName?: string | null;
  isVerifiedMerchant?: boolean;
  /** `false` for social-only accounts that never set a password. */
  hasPassword?: boolean;
  /** Social providers linked to the account, e.g. `google`, `apple`. */
  linkedProviders?: string[];
  /** Absolute URL, or an API-relative `/api/auth/avatars/...` path. */
  avatarUrl?: string | null;
  /** Language the account receives messages in. */
  preferredLanguage?: PreferredLanguage;
  /** The stored terms acceptance is missing or out of date (R55). */
  requiresTermsAcceptance?: boolean;
}

export interface AuthTokenResponse {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  expiresIn?: number;
  user?: AuthUser;
  requiresProfileCompletion?: boolean;
  isNewUser?: boolean;
}

export interface GoogleOAuthResponse {
  user: AuthUser | null;
  requiresProfileCompletion: boolean;
  isNewUser: boolean;
}

export interface RegisterResponse {
  requiresEmailVerification: boolean;
  email: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
}

export interface ResendEmailOtpResponse {
  sent: boolean;
  cooldownSeconds: number;
}
