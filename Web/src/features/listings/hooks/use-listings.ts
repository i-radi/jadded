"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import { useI18n } from "@/hooks/use-i18n";
import { track } from "@/lib/analytics";
import { listingsApi } from "@/features/listings/api/listings-api";
import { listingsKeys } from "@/features/listings/api/query-keys";
import type {
  CreateListingPayload,
  CreateListingReportPayload,
  ListingStatus,
} from "@/features/listings/types";

export function useSellerQuota() {
  return useQuery({
    queryKey: listingsKeys.quota(),
    queryFn: () => listingsApi.getSellerQuota(),
  });
}

export function useListingCategories() {
  return useQuery({
    queryKey: listingsKeys.categories(),
    queryFn: () => listingsApi.getCategoriesTree(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useListingActiveGeo() {
  return useQuery({
    queryKey: listingsKeys.activeGeo(),
    queryFn: () => listingsApi.getActiveGeo(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateListing() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn: ({
      payload,
      idempotencyKey,
    }: {
      payload: CreateListingPayload;
      idempotencyKey?: string;
    }) => listingsApi.createListing(payload, idempotencyKey),
    meta: { skipGlobalErrorToast: true },
    onSuccess: (listing) => {
      track({
        name: "submit_listing",
        listingId: listing.id,
        category: listing.categoryId,
      });
      queryClient.invalidateQueries({ queryKey: listingsKeys.all });
      toast.success(t("toast.listingCreated"));
      router.push("/my-listings");
      router.refresh();
    },
  });
}

export function useMyListings(params?: {
  page?: number;
  pageSize?: number;
  status?: ListingStatus;
  search?: string;
}) {
  return useQuery({
    queryKey: listingsKeys.myPaged(params ?? {}),
    queryFn: () => listingsApi.listMyListings(params),
    placeholderData: keepPreviousData,
  });
}

export function useManagedListing(id: string) {
  return useQuery({
    queryKey: listingsKeys.detail(id),
    queryFn: () => listingsApi.getManagedListing(id),
    enabled: Boolean(id),
  });
}

export function useUpdateListing() {
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: CreateListingPayload;
    }) => listingsApi.updateListing(id, payload),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: listingsKeys.all });
      toast.success(t("toast.listingUpdated"));
    },
  });
}

export function useMarkListingSold() {
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: (id: string) => listingsApi.markListingSold(id),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: listingsKeys.all });
      toast.success(t("toast.listingMarkedSold"));
    },
    onError: (error) => {
      toast.error(getUserFriendlyErrorMessage(error, lang));
    },
  });
}

export function useResubmitListing() {
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: (id: string) => listingsApi.resubmitListing(id),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: listingsKeys.all });
      toast.success(t("toast.listingResubmitted"));
    },
    onError: (error) => {
      toast.error(getUserFriendlyErrorMessage(error, lang));
    },
  });
}

/** One-tap seller action; list and quota refresh even when the API refuses. */
function useSellerListingAction(
  action: (id: string) => Promise<unknown>,
  successKey: "toast.listingRenewed" | "toast.listingReactivated"
) {
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: action,
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      toast.success(t(successKey));
    },
    onError: (error) => {
      toast.error(getUserFriendlyErrorMessage(error, lang));
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: listingsKeys.all }),
  });
}

export function useRenewListing() {
  return useSellerListingAction(
    (id) => listingsApi.renewListing(id),
    "toast.listingRenewed"
  );
}

export function useReactivateListing() {
  return useSellerListingAction(
    (id) => listingsApi.reactivateListing(id),
    "toast.listingReactivated"
  );
}

export function useDeleteListing() {
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: (id: string) => listingsApi.deleteListing(id),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: listingsKeys.all });
      toast.success(t("toast.listingDeleted"));
    },
    onError: (error) => {
      toast.error(getUserFriendlyErrorMessage(error, lang));
    },
  });
}

/**
 * Boost mutation. Errors are NOT toasted here: the caller renders them inline
 * (BOOST_NOT_AVAILABLE needs a link to the pricing page).
 */
export function useBoostListing() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => listingsApi.boostListing(id),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: listingsKeys.all });
      // Boost balance / featured dates shown by the subscription screens.
      queryClient.invalidateQueries({ queryKey: ["subscriptions"] });
    },
  });
}

export function useReportListing() {
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: ({
      listingId,
      payload,
    }: {
      listingId: string;
      payload: CreateListingReportPayload;
    }) => listingsApi.reportListing(listingId, payload),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      toast.success(t("toast.reportSubmitted"));
    },
    onError: (error) => {
      toast.error(getUserFriendlyErrorMessage(error, lang));
    },
  });
}
