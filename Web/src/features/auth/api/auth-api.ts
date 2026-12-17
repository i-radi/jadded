import { authHttpClient } from "@/lib/api/http-client";
import type { AuthUser } from "@/types/common";
import type {
  LoginFormValues,
  RegisterFormValues,
} from "@/features/auth/schemas/auth-schemas";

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
    authHttpClient.post<AuthResponse>("/register", payload),
  logout: () => authHttpClient.post<{ success: boolean }>("/logout"),
  deleteAccount: () =>
    authHttpClient.post<{ success: boolean }>("/delete-account"),
};
