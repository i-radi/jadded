"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import type { DataTableQueryParams } from "@/lib/table/table-contract";
import { useI18n } from "@/hooks/use-i18n";
import { adminUsersApi } from "@/features/admin-users/api/admin-users-api";
import { adminUsersKeys } from "@/features/admin-users/api/query-keys";
import type {
  BanUserBody,
  ReclassifyMerchantPayload,
  UnbanUserBody,
  UpdateUserRoleBody,
  VerifyMerchantPayload,
} from "@/features/admin-users/types";

export function useAdminUsersPaged(params: DataTableQueryParams) {
  return useQuery({
    queryKey: adminUsersKeys.paged(params),
    queryFn: () => adminUsersApi.listPaged(params),
    placeholderData: keepPreviousData,
  });
}

export function useVerifyMerchant() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: VerifyMerchantPayload) =>
      adminUsersApi.verifyMerchant(payload),
    onSuccess: (user) => {
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
      toast.success(
        user.isVerifiedMerchant
          ? `تم توثيق التاجر ${user.fullName}`
          : `تم إلغاء توثيق ${user.fullName}`
      );
    },
  });
}

export function useReclassifyMerchant() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: ReclassifyMerchantPayload) =>
      adminUsersApi.reclassifyMerchant(payload),
    onSuccess: (user) => {
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
      toast.success(`تم تحويل ${user.fullName} إلى حساب تاجر`);
    },
  });
}

export function useBanUser() {
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: BanUserBody }) =>
      adminUsersApi.banUser(id, body),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
      toast.success(t("toast.userBanned"));
    },
    onError: (error) => {
      toast.error(getUserFriendlyErrorMessage(error, lang));
    },
  });
}

export function useUnbanUser() {
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: ({ id, body }: { id: string; body?: UnbanUserBody }) =>
      adminUsersApi.unbanUser(id, body),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
      toast.success(t("toast.userUnbanned"));
    },
    onError: (error) => {
      toast.error(getUserFriendlyErrorMessage(error, lang));
    },
  });
}

export function useUpdateUserRole() {
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateUserRoleBody }) =>
      adminUsersApi.updateUserRole(id, body),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
      toast.success(t("toast.userRoleUpdated"));
    },
    onError: (error) => {
      toast.error(getUserFriendlyErrorMessage(error, lang));
    },
  });
}
