"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useI18n } from "@/hooks/use-i18n";
import { listingsApi } from "@/features/listings/api/listings-api";
import { listingsKeys } from "@/features/listings/api/query-keys";
import type { CreateListingPayload } from "@/features/listings/types";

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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: listingsKeys.all });
      toast.success(t("toast.listingCreated"));
      router.push("/my-listings");
      router.refresh();
    },
  });
}
