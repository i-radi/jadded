"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import type { WebTranslationKey } from "@/lib/i18n";
import type { DataTableQueryParams } from "@/lib/table/table-contract";
import { useI18n } from "@/hooks/use-i18n";
import { adminUsersApi } from "@/features/admin-users/api/admin-users-api";
import { adminUsersKeys } from "@/features/admin-users/api/query-keys";
import type {
  BanUserBody,
  ReclassifyMerchantPayload,
  SetListingLimitBody,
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
  const { t } = useI18n();

  return useMutation({
    mutationFn: (payload: VerifyMerchantPayload) =>
      adminUsersApi.verifyMerchant(payload),
    onSuccess: (user) => {
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
      const message = t(
        user.isVerifiedMerchant
          ? "adminUsers.merchantVerifiedDone"
          : "adminUsers.merchantUnverifiedDone"
      );
      toast.success(`${message}: ${user.fullName}`);
    },
  });
}

export function useReclassifyMerchant() {
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn: (payload: ReclassifyMerchantPayload) =>
      adminUsersApi.reclassifyMerchant(payload),
    meta: { skipGlobalErrorToast: true },
    onSuccess: (user) => {
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
      toast.success(
        `${t("adminUsers.reclassifiedMerchantDone")}: ${user.fullName}`
      );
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

// The dialogs show the error themselves; the list is refreshed either way,
// because a refusal means the row on screen is out of date.
function useAccountLimitMutation<TVariables>(
  mutationFn: (variables: TVariables) => Promise<unknown>,
  successKey: WebTranslationKey
) {
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn,
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => toast.success(t(successKey)),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all }),
  });
}

export function useDeleteUserAccount() {
  return useAccountLimitMutation(
    ({ id, reason }: { id: string; reason: string }) =>
      adminUsersApi.deleteAccount(id, reason),
    "adminUsers.accountDeletedDone"
  );
}

export function useSetListingLimit() {
  return useAccountLimitMutation(
    ({ id, body }: { id: string; body: SetListingLimitBody }) =>
      adminUsersApi.setListingLimit(id, body),
    "adminUsers.limitSaved"
  );
}

export function useClearListingLimit() {
  return useAccountLimitMutation(
    ({ id, reason }: { id: string; reason?: string }) =>
      adminUsersApi.clearListingLimit(id, reason),
    "adminUsers.limitRemoved"
  );
}

export function useReclassifyIndividual() {
  return useAccountLimitMutation(
    ({ id, reason }: { id: string; reason: string }) =>
      adminUsersApi.reclassifyIndividual(id, reason),
    "adminUsers.individualDone"
  );
}

export function useVerifyPhone() {
  return useAccountLimitMutation(
    ({ id, reason }: { id: string; reason: string }) =>
      adminUsersApi.verifyPhone(id, reason),
    "adminUsers.phoneVerifiedDone"
  );
}

export function useClearPhone() {
  return useAccountLimitMutation(
    ({ id, reason }: { id: string; reason: string }) =>
      adminUsersApi.clearPhone(id, reason),
    "adminUsers.phoneClearedDone"
  );
}
