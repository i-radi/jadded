"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import type { DataTableQueryParams } from "@/lib/table/table-contract";
import { adminUsersApi } from "@/features/admin-users/api/admin-users-api";
import { adminUsersKeys } from "@/features/admin-users/api/query-keys";
import type {
  ReclassifyMerchantPayload,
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
