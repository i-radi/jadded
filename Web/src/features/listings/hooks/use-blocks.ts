"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { useI18n } from "@/hooks/use-i18n";
import { blocksApi } from "@/features/listings/api/blocks-api";
import { listingsKeys } from "@/features/listings/api/query-keys";
import type { PublicListingDetail } from "@/features/listings/types";

export function useBlockedUsers(page: number) {
  return useQuery({
    queryKey: listingsKeys.blocked(page),
    queryFn: () => blocksApi.list(page),
    placeholderData: keepPreviousData,
    meta: { silent: true },
  });
}

/**
 * Drops what the block changes. Feed and favourites are reset rather than only
 * invalidated, so a blocked seller's listings never flash from the cache.
 */
function applyBlockState(
  queryClient: QueryClient,
  sellerId: string,
  isSellerBlocked: boolean
) {
  queryClient.setQueriesData<PublicListingDetail>(
    { queryKey: listingsKeys.publicDetailAll() },
    (current) =>
      current?.seller.id === sellerId
        ? { ...current, isSellerBlocked }
        : current
  );
  void queryClient.invalidateQueries({
    queryKey: listingsKeys.publicDetailAll(),
  });
  void queryClient.resetQueries({ queryKey: listingsKeys.feedAll() });
  void queryClient.resetQueries({ queryKey: listingsKeys.favoritesAll() });
  void queryClient.invalidateQueries({ queryKey: listingsKeys.blockedAll() });
}

export function useBlockSeller() {
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn: ({ userId, name }: { userId: string; name: string }) =>
      blocksApi.block(userId, name),
    meta: { skipGlobalErrorToast: true },
    onSuccess: (_data, { userId }) => {
      applyBlockState(queryClient, userId, true);
      toast.success(t("blocks.blockedToast"));
    },
  });
}

export function useUnblockUser() {
  const queryClient = useQueryClient();
  const { t } = useI18n();

  return useMutation({
    mutationFn: (userId: string) => blocksApi.unblock(userId),
    onSuccess: (_data, userId) => {
      applyBlockState(queryClient, userId, false);
      toast.success(t("blocks.unblockedToast"));
    },
  });
}
