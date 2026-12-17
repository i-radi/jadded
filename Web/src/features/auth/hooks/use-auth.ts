"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { authApi, authKeys } from "@/features/auth/api/auth-api";
import type {
  LoginFormValues,
  RegisterFormValues,
} from "@/features/auth/schemas/auth-schemas";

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

  return useMutation({
    mutationFn: (values: LoginFormValues) => authApi.login(values),
    meta: { skipGlobalErrorToast: true },
    onSuccess: (data) => {
      queryClient.setQueryData(authKeys.me(), data.user);
      toast.success("Welcome back!");
      router.push(redirectTo);
      router.refresh();
    },
  });
}

export function useRegister() {
  const router = useRouter();
  const queryClient = useQueryClient();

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
    onSuccess: (data) => {
      queryClient.setQueryData(authKeys.me(), data.user);
      toast.success("Account created successfully!");
      router.push("/");
      router.refresh();
    },
  });
}

export function useLogout() {
  const router = useRouter();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => authApi.logout(),
    onSuccess: () => {
      queryClient.setQueryData(authKeys.me(), null);
      queryClient.clear();
      toast.success("You have been signed out.");
      router.push("/login");
      router.refresh();
    },
  });
}

export function useDeleteAccount() {
  const router = useRouter();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => authApi.deleteAccount(),
    onSuccess: () => {
      queryClient.setQueryData(authKeys.me(), null);
      queryClient.clear();
      toast.success("تم حذف حسابك بنجاح.");
      router.push("/login");
      router.refresh();
    },
  });
}
