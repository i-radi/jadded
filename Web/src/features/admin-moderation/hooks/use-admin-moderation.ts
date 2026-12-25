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
import { adminModerationApi } from "@/features/admin-moderation/api/admin-moderation-api";
import { adminModerationKeys } from "@/features/admin-moderation/api/query-keys";
import type {
  AdminListingStatus,
  ModerationActionBody,
} from "@/features/admin-moderation/types";

export function useModerationQueuePaged(params: DataTableQueryParams) {
  return useQuery({
    queryKey: adminModerationKeys.queuePaged(params),
    queryFn: () => adminModerationApi.listModerationQueuePaged(params),
    placeholderData: keepPreviousData,
  });
}

export function useModerationListingDetail(id: string | null) {
  return useQuery({
    queryKey: adminModerationKeys.detail(id ?? ""),
    queryFn: () => adminModerationApi.getManagedListingDetail(id ?? ""),
    enabled: Boolean(id),
  });
}

export function useApproveListing() {
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: ({ id, body }: { id: string; body?: ModerationActionBody }) =>
      adminModerationApi.approveListing(id, body),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminModerationKeys.all });
      toast.success(t("toast.moderationApproved"));
    },
    onError: (error) => {
      toast.error(getUserFriendlyErrorMessage(error, lang));
    },
  });
}

export function useRequestListingRevision() {
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) =>
      adminModerationApi.requestListingRevision(id, { note }),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminModerationKeys.all });
      toast.success(t("toast.moderationRevisionRequested"));
    },
    onError: (error) => {
      toast.error(getUserFriendlyErrorMessage(error, lang));
    },
  });
}

export function useRejectListing() {
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) =>
      adminModerationApi.rejectListing(id, { note }),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminModerationKeys.all });
      toast.success(t("toast.moderationRejected"));
    },
    onError: (error) => {
      toast.error(getUserFriendlyErrorMessage(error, lang));
    },
  });
}

export function useAdminListingsPaged(
  params: DataTableQueryParams,
  status: AdminListingStatus | null
) {
  return useQuery({
    queryKey: adminModerationKeys.listingsPaged(params, status),
    queryFn: () => adminModerationApi.listListingsPaged(params, status),
    placeholderData: keepPreviousData,
  });
}

export function useAdminListingDetail(id: string) {
  return useQuery({
    queryKey: adminModerationKeys.listingDetail(id),
    queryFn: () => adminModerationApi.getListingDetail(id),
  });
}

export function useTakedownListing() {
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      adminModerationApi.takedownListing(id, reason),
    // The dialog shows the error itself.
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => toast.success(t("takedown.done")),
    // Also after a refusal: the listing has changed under the admin.
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: adminModerationKeys.all }),
  });
}

export function useRemoveListingVideo() {
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      adminModerationApi.removeListingVideo(id, reason),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => toast.success(t("video.removed")),
    onError: (error) => toast.error(getUserFriendlyErrorMessage(error, lang)),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: adminModerationKeys.all }),
  });
}
