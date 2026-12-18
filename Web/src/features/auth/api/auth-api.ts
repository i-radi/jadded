import { authHttpClient } from "@/lib/api/http-client";
import type {
  AuthUser,
  RegisterResponse,
  ResendEmailOtpResponse,
} from "@/types/common";
import type {
  LoginFormValues,
  RegisterFormValues,
  VerifyEmailFormValues,
} from "@/features/auth/schemas/auth-schemas";

export type { RegisterResponse, ResendEmailOtpResponse };

export const authKeys = {
  all: ["auth"] as const,
  me: () => [...authKeys.all, "me"] as const,
};

export interface AuthResponse {
  user: AuthUser | null;
}

export const authApi = {
  me: () => authHttpClient.get<AuthResponse>("/me"),
  login: (payload: LoginFormValues) =>
    authHttpClient.post<AuthResponse>("/login", payload),
  register: (payload: Omit<RegisterFormValues, "confirmPassword">) =>
    authHttpClient.post<RegisterResponse>("/register", payload),
  verifyEmailOtp: (payload: VerifyEmailFormValues) =>
    authHttpClient.post<AuthResponse>("/email-otp-verify", payload),
  resendEmailOtp: (payload: { email: string }) =>
    authHttpClient.post<ResendEmailOtpResponse>("/email-otp-resend", payload),
  logout: () => authHttpClient.post<{ success: boolean }>("/logout"),
  deleteAccount: () =>
    authHttpClient.post<{ success: boolean }>("/delete-account"),
};
