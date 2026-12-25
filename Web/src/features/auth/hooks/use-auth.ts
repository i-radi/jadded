"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  authApi,
  authKeys,
  type DeleteAccountProof,
} from "@/features/auth/api/auth-api";
import type {
  ChangePasswordFormValues,
  CompleteProfileFormValues,
  LoginFormValues,
  RegisterFormValues,
  ResetPasswordFormValues,
  VerifyEmailFormValues,
} from "@/features/auth/schemas/auth-schemas";
import { useI18n } from "@/hooks/use-i18n";
import { track } from "@/lib/analytics";
import type { AuthUser } from "@/types/common";

export function useCurrentUser() {
  return useQuery({
    queryKey: authKeys.me(),
    queryFn: async () => {
      const data = await authApi.me();
      return data.user;
    },
    staleTime: 5 * 60 * 1000,
    meta: { silent: true },
  });
}

export function useLogin(redirectTo = "/") {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn: (values: LoginFormValues) => authApi.login(values),
    meta: { skipGlobalErrorToast: true },
    onSuccess: (data) => {
      queryClient.setQueryData(authKeys.me(), data.user);
      toast.success(t("toast.welcomeBack"));
      router.push(redirectTo);
      router.refresh();
    },
  });
}

export function useGoogleLogin(redirectTo = "/") {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn: (idToken: string) => authApi.googleLogin(idToken),
    meta: { skipGlobalErrorToast: true },
    onSuccess: (data) => {
      queryClient.setQueryData(authKeys.me(), data.user);
      if (data.isNewUser) {
        track({
          name: "complete_registration",
          method: "google",
          userId: data.user?.id,
        });
      }
      if (data.requiresProfileCompletion) {
        const params = new URLSearchParams();
        if (redirectTo && redirectTo !== "/") {
          params.set("redirect", redirectTo);
        }
        const qs = params.toString();
        router.push(qs ? `/complete-profile?${qs}` : "/complete-profile");
        router.refresh();
        return;
      }
      toast.success(t("toast.welcomeBack"));
      router.push(redirectTo);
      router.refresh();
    },
  });
}

export function useUpdateProfile(redirectTo = "/") {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn: (values: CompleteProfileFormValues) =>
      authApi.updateProfile(values),
    meta: { skipGlobalErrorToast: true },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: authKeys.me() });
      toast.success(t("toast.profileCompleted"));
      router.push(redirectTo);
      router.refresh();
    },
  });
}

/** Edit profile: stays on the page and re-reads the account. */
export function useSaveProfile() {
  const queryClient = useQueryClient();
  // /api/auth/me re-reads the profile and refreshes the session cookie.
  const refreshUser = () =>
    void queryClient.invalidateQueries({ queryKey: authKeys.me() });
  const mutation = useMutation({
    mutationFn: (values: CompleteProfileFormValues) =>
      authApi.updateProfile(values),
    meta: { skipGlobalErrorToast: true },
    onSuccess: (user) => {
      queryClient.setQueryData(authKeys.me(), user);
      refreshUser();
    },
  });
  return { ...mutation, refreshUser };
}

function useAvatarMutation<TVariables>(
  mutationFn: (variables: TVariables) => Promise<AuthUser>,
  successKey: "toast.avatarUpdated" | "toast.avatarRemoved"
) {
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn,
    meta: { skipGlobalErrorToast: true },
    onSuccess: (user) => {
      queryClient.setQueryData(authKeys.me(), user);
      toast.success(t(successKey));
      // /api/auth/me re-reads the profile and refreshes the session cookie.
      void queryClient.invalidateQueries({ queryKey: authKeys.me() });
    },
  });
}

export function useUploadAvatar() {
  return useAvatarMutation(
    (file: File) => authApi.uploadAvatar(file),
    "toast.avatarUpdated"
  );
}

export function useRemoveAvatar() {
  return useAvatarMutation<void>(
    () => authApi.removeAvatar(),
    "toast.avatarRemoved"
  );
}

export function useRegister() {
  const router = useRouter();
  const { t } = useI18n();

  return useMutation({
    mutationFn: (values: RegisterFormValues) =>
      authApi.register({
        fullName: values.fullName,
        email: values.email,
        password: values.password,
        phoneNumber: values.phoneNumber,
        accountType: values.accountType,
        showroomName:
          values.accountType === "Merchant" ? values.showroomName : undefined,
      }),
    meta: { skipGlobalErrorToast: true },
    onSuccess: (data, variables) => {
      const targetEmail = data?.email || variables.email.trim();
      const params = new URLSearchParams({ email: targetEmail });
      if (
        typeof data?.resendCooldownSeconds === "number" &&
        data.resendCooldownSeconds > 0
      ) {
        params.set("cooldown", String(data.resendCooldownSeconds));
      }
      toast.success(t("toast.verificationCodeSent"));
      router.push(`/verify-email?${params.toString()}`);
    },
  });
}

export function useVerifyEmailOtp(redirectTo = "/") {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn: (values: VerifyEmailFormValues) =>
      authApi.verifyEmailOtp(values),
    meta: { skipGlobalErrorToast: true },
    onSuccess: (data) => {
      queryClient.setQueryData(authKeys.me(), data.user);
      track({
        name: "complete_registration",
        method: "email",
        userId: data.user?.id,
      });
      toast.success(t("toast.emailVerified"));
      router.push(redirectTo);
      router.refresh();
    },
  });
}

export function useResendEmailOtp() {
  const { t } = useI18n();

  return useMutation({
    mutationFn: (email: string) => authApi.resendEmailOtp({ email }),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      toast.success(t("toast.verificationCodeSent"));
    },
  });
}

export function useForgotPassword() {
  const { lang } = useI18n();

  return useMutation({
    mutationFn: (email: string) => authApi.forgotPassword({ email }, lang),
    meta: { skipGlobalErrorToast: true },
  });
}

export function useResetPassword() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: ({ email, code, newPassword }: ResetPasswordFormValues) =>
      authApi.resetPassword({ email, code, newPassword }, lang),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      queryClient.setQueryData(authKeys.me(), null);
      toast.success(t("toast.passwordReset"));
      router.push("/login");
      router.refresh();
    },
  });
}

export function useChangePassword() {
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: ({ currentPassword, newPassword }: ChangePasswordFormValues) =>
      authApi.changePassword({ currentPassword, newPassword }, lang),
    meta: { skipGlobalErrorToast: true },
    onSuccess: (data) => {
      if (data.user) {
        queryClient.setQueryData(authKeys.me(), data.user);
      }
      toast.success(t("toast.passwordChanged"));
    },
  });
}

export function useAcceptTerms() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => authApi.acceptTerms(),
    meta: { skipGlobalErrorToast: true },
    onSuccess: (user) => {
      queryClient.setQueryData(authKeys.me(), user);
      // /api/auth/me re-reads the profile and refreshes the session cookie.
      void queryClient.invalidateQueries({ queryKey: authKeys.me() });
    },
  });
}

export function useLogout() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn: () => authApi.logout(),
    onSuccess: () => {
      queryClient.setQueryData(authKeys.me(), null);
      queryClient.clear();
      toast.success(t("toast.signedOut"));
      router.push("/login");
      router.refresh();
    },
  });
}

export function useDeleteAccount() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: (proof: DeleteAccountProof) =>
      authApi.deleteAccount(proof, lang),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      queryClient.setQueryData(authKeys.me(), null);
      queryClient.clear();
      toast.success(t("toast.accountDeleted"));
      router.push("/login");
      router.refresh();
    },
  });
}
