"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import type { DataTableQueryParams } from "@/lib/table/table-contract";
import { useI18n } from "@/hooks/use-i18n";
import { adminPaymentsApi } from "@/features/admin-payments/api/admin-payments-api";
import { adminPaymentsKeys } from "@/features/admin-payments/api/query-keys";
import type { PaymentSettings } from "@/features/admin-payments/types";

export function useAdminManualProofs(params: DataTableQueryParams) {
  return useQuery({
    queryKey: adminPaymentsKeys.proofsPaged(params),
    queryFn: () => adminPaymentsApi.listManualProofs(params),
    placeholderData: keepPreviousData,
  });
}

/** Errors are rendered inside the review dialog by the caller. */
export function useApproveProof() {
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) =>
      adminPaymentsApi.approveProof(id, note),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      toast.success(t("toast.paymentApproved"));
    },
    onSettled: () => {
      // Also refresh on failure: PAYMENT_PROOF_NOT_PENDING means the row is stale.
      queryClient.invalidateQueries({ queryKey: adminPaymentsKeys.proofs() });
    },
  });
}

export function useRejectProof() {
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      adminPaymentsApi.rejectProof(id, reason),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      toast.success(t("toast.paymentRejected"));
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: adminPaymentsKeys.proofs() });
    },
  });
}

export function usePaymentSettings() {
  return useQuery({
    queryKey: adminPaymentsKeys.settings(),
    queryFn: () => adminPaymentsApi.getPaymentSettings(),
    meta: { silent: true },
  });
}

export function useUpdatePaymentSettings() {
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn: (body: PaymentSettings) =>
      adminPaymentsApi.updatePaymentSettings(body),
    meta: { skipGlobalErrorToast: true },
    onSuccess: (saved) => {
      queryClient.setQueryData(adminPaymentsKeys.settings(), saved);
      toast.success(t("toast.paymentSettingsSaved"));
    },
  });
}
