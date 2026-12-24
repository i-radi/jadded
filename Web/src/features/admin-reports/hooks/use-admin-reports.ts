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
import { adminReportsApi } from "@/features/admin-reports/api/admin-reports-api";
import { adminReportsKeys } from "@/features/admin-reports/api/query-keys";
import type { ResolveReportsBody } from "@/features/admin-reports/types";

export function useAdminReportsPaged(params: DataTableQueryParams) {
  return useQuery({
    queryKey: adminReportsKeys.paged(params),
    queryFn: () => adminReportsApi.listReportsPaged(params),
    placeholderData: keepPreviousData,
  });
}

export function useUpholdReports() {
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: async ({
      listingId,
      sellerId,
      note,
      banSeller,
      reclassifyMerchant,
    }: {
      listingId: string;
      sellerId: string;
      note: string;
      banSeller?: boolean;
      reclassifyMerchant?: boolean;
    }) => {
      const res = await adminReportsApi.upholdListingReports(listingId, {
        note,
      });
      if (reclassifyMerchant) {
        await adminReportsApi.reclassifySellerMerchant(sellerId, note);
      }
      if (banSeller) {
        await adminReportsApi.banSeller(sellerId, note);
      }
      return res;
    },
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminReportsKeys.all });
      toast.success(t("toast.reportsUpheld"));
    },
    onError: (error) => {
      toast.error(getUserFriendlyErrorMessage(error, lang));
    },
  });
}

export function useDismissReports() {
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: ({
      listingId,
      body,
    }: {
      listingId: string;
      body?: ResolveReportsBody;
    }) => adminReportsApi.dismissListingReports(listingId, body),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminReportsKeys.all });
      toast.success(t("toast.reportsDismissed"));
    },
    onError: (error) => {
      toast.error(getUserFriendlyErrorMessage(error, lang));
    },
  });
}

export function useTakedownReportedListing() {
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn: ({ listingId, reason }: { listingId: string; reason: string }) =>
      adminReportsApi.takedownListing(listingId, reason),
    // The dialog shows the error itself.
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => toast.success(t("takedown.done")),
    // Also after a refusal: the listing has changed under the admin.
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: adminReportsKeys.all }),
  });
}
