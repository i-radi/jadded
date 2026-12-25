import { LEGAL_VERSION } from "@/content/legal/meta";
import { getAttribution } from "@/lib/analytics";
import { apiClient, authHttpClient } from "@/lib/api/http-client";
import type {
  AuthUser,
  GoogleOAuthResponse,
  RegisterResponse,
  ResendEmailOtpResponse,
} from "@/types/common";
import type {
  CompleteProfileFormValues,
  LoginFormValues,
  RegisterFormValues,
  VerifyEmailFormValues,
} from "@/features/auth/schemas/auth-schemas";
import type { WebLang } from "@/lib/i18n";

export type {
  GoogleOAuthResponse,
  RegisterResponse,
  ResendEmailOtpResponse,
};

export const authKeys = {
  all: ["auth"] as const,
  me: () => [...authKeys.all, "me"] as const,
};

export interface ForgotPasswordResponse {
  sent: boolean;
  cooldownSeconds: number;
}

/** Proof of identity for account deletion. */
export type DeleteAccountProof =
  | { password: string }
  | { provider: "google"; idToken: string };

export interface AuthResponse {
  user: AuthUser | null;
}

/** Lets the API pick the language of the password emails. */
const inLanguage = (lang: WebLang) => ({
  headers: { "Accept-Language": lang },
});

export const authApi = {
  me: () => authHttpClient.get<AuthResponse>("/me"),
  login: (payload: LoginFormValues) =>
    authHttpClient.post<AuthResponse>("/login", payload),
  googleLogin: (idToken: string) =>
    authHttpClient.post<GoogleOAuthResponse>("/oauth-google", {
      idToken,
      acceptedTermsVersion: LEGAL_VERSION,
      attribution: getAttribution(),
    }),
  register: (payload: Omit<RegisterFormValues, "confirmPassword">) =>
    authHttpClient.post<RegisterResponse>("/register", {
      ...payload,
      acceptedTermsVersion: LEGAL_VERSION,
      attribution: getAttribution(),
    }),
  verifyEmailOtp: (payload: VerifyEmailFormValues) =>
    authHttpClient.post<AuthResponse>("/email-otp-verify", payload),
  resendEmailOtp: (payload: { email: string }) =>
    authHttpClient.post<ResendEmailOtpResponse>("/email-otp-resend", payload),
  forgotPassword: (payload: { email: string }, lang: WebLang) =>
    authHttpClient.post<ForgotPasswordResponse>(
      "/password-forgot",
      payload,
      inLanguage(lang)
    ),
  resetPassword: (
    payload: { email: string; code: string; newPassword: string },
    lang: WebLang
  ) =>
    authHttpClient.post<{ reset: boolean }>(
      "/password-reset",
      payload,
      inLanguage(lang)
    ),
  changePassword: (
    payload: { currentPassword: string; newPassword: string },
    lang: WebLang
  ) =>
    authHttpClient.post<AuthResponse>(
      "/password-change",
      payload,
      inLanguage(lang)
    ),
  updateProfile: (payload: CompleteProfileFormValues) =>
    apiClient.put<AuthUser>("/auth/profile", {
      fullName: payload.fullName,
      phoneNumber: payload.phoneNumber,
      accountType: payload.accountType,
      showroomName:
        payload.accountType === "Merchant" ? payload.showroomName : undefined,
    }),
  /** `PUT /auth/language` — language of the account's emails and notifications. */
  updateLanguage: (language: WebLang) =>
    apiClient.put<AuthUser>("/auth/language", { language }),
  /** `POST /auth/me/avatar` — multipart field `file`; returns the updated user. */
  uploadAvatar: (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return apiClient.post<AuthUser>("/auth/me/avatar", formData, {
      timeoutMs: 30_000,
    });
  },
  /** `DELETE /auth/me/avatar` — idempotent; returns the updated user. */
  removeAvatar: () => apiClient.delete<AuthUser>("/auth/me/avatar"),
  /** `POST /auth/terms/accept` — idempotent; returns the updated user. */
  acceptTerms: () =>
    apiClient.post<AuthUser>("/auth/terms/accept", { version: LEGAL_VERSION }),
  logout: () => authHttpClient.post<{ success: boolean }>("/logout"),
  deleteAccount: (proof: DeleteAccountProof, lang: WebLang) =>
    authHttpClient.post<{ success: boolean }>(
      "/delete-account",
      proof,
      inLanguage(lang)
    ),
};
