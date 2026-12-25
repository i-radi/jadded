"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { isAppError } from "@/lib/errors/app-error";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import { useI18n } from "@/hooks/use-i18n";
import {
  discoveryApi,
  FAVORITES_PAGE_SIZE,
} from "@/features/listings/api/discovery-api";
import { listingsKeys } from "@/features/listings/api/query-keys";
import { buildLoginRedirectUrl } from "@/features/listings/utils/discovery-utils";
import type {
  ContactChannel,
  PagedResult,
  PublicFeedQuery,
  PublicListingDetail,
  PublicListingSummary,
} from "@/features/listings/types";

/** Sends a guest to the login page and brings them back to the current URL. */
export function redirectToLogin(): void {
  if (typeof window === "undefined") return;
  const returnPath = `${window.location.pathname}${window.location.search}`;
  window.location.assign(buildLoginRedirectUrl(returnPath));
}

export function isAuthRequiredError(error: unknown): boolean {
  return (
    isAppError(error) &&
    (error.status === 401 ||
      error.apiCode === "CONTACT_AUTH_REQUIRED" ||
      error.code === "UNAUTHORIZED")
  );
}

/**
 * Public discovery feed. `viewerKey` separates cached pages per signed-in
 * state because `isFavorite` differs between guests and members.
 */
export function useListingsFeed(
  query: PublicFeedQuery,
  viewerKey: string,
  enabled = true,
  /** Server-rendered page of exactly this query. */
  initialData?: PagedResult<PublicListingSummary>
) {
  return useQuery({
    queryKey: listingsKeys.feed({ ...query, viewerKey }),
    queryFn: () => discoveryApi.listFeed(query),
    placeholderData: keepPreviousData,
    initialData,
    enabled,
    meta: { silent: true },
  });
}

/**
 * Public listing detail. The page fetches it once on the server (one view
 * increment) and hands it over as `initialData`, so the client only calls
 * the endpoint itself when the server render could not reach the API.
 */
export function usePublicListing(
  id: string,
  initialData?: PublicListingDetail
) {
  return useQuery({
    queryKey: listingsKeys.publicDetail(id),
    queryFn: () => discoveryApi.getPublicListing(id),
    initialData,
    staleTime: 5 * 60 * 1000,
    enabled: Boolean(id),
    meta: { silent: true },
  });
}

export function useFavoriteListings(page: number) {
  const params = { page, pageSize: FAVORITES_PAGE_SIZE };
  return useQuery({
    queryKey: listingsKeys.favorites(params),
    queryFn: () => discoveryApi.listFavorites(params),
    placeholderData: keepPreviousData,
    meta: { silent: true },
  });
}

function patchFavoriteInCache(
  queryClient: QueryClient,
  listingId: string,
  isFavorite: boolean
) {
  queryClient.setQueriesData<PagedResult<PublicListingSummary>>(
    { queryKey: listingsKeys.feedAll() },
    (current) =>
      current
        ? {
            ...current,
            items: current.items.map((item) =>
              item.id === listingId ? { ...item, isFavorite } : item
            ),
          }
        : current
  );
  queryClient.setQueryData<PublicListingDetail>(
    listingsKeys.publicDetail(listingId),
    (current) => (current ? { ...current, isFavorite } : current)
  );
}

/**
 * Heart toggle with an optimistic cache update. A 401 sends the visitor to
 * the login page with a return URL instead of showing an error toast.
 */
export function useToggleFavorite() {
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: async ({
      listingId,
      isFavorite,
    }: {
      listingId: string;
      isFavorite: boolean;
    }) => {
      if (isFavorite) {
        await discoveryApi.addFavorite(listingId);
      } else {
        await discoveryApi.removeFavorite(listingId);
      }
      return { listingId, isFavorite };
    },
    meta: { skipGlobalErrorToast: true },
    onMutate: ({ listingId, isFavorite }) => {
      patchFavoriteInCache(queryClient, listingId, isFavorite);
    },
    onSuccess: ({ isFavorite }) => {
      toast.success(
        isFavorite ? t("toast.favoriteAdded") : t("toast.favoriteRemoved")
      );
    },
    onError: (error, { listingId, isFavorite }) => {
      patchFavoriteInCache(queryClient, listingId, !isFavorite);
      if (isAuthRequiredError(error)) {
        redirectToLogin();
        return;
      }
      toast.error(getUserFriendlyErrorMessage(error, lang));
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: listingsKeys.favoritesAll() });
    },
  });
}

/**
 * Localized message for a failed contact reveal, or `null` when the visitor
 * must sign in (the caller redirects instead of showing a message).
 */
export function getContactRevealErrorMessage(
  error: unknown,
  t: ReturnType<typeof useI18n>["t"],
  lang: "ar" | "en"
): string | null {
  if (isAuthRequiredError(error)) return null;
  if (isAppError(error)) {
    // Neutral on purpose: nothing tells the caller they were blocked.
    if (error.apiCode === "USER_BLOCKED") {
      return t("err.userBlocked");
    }
    if (error.apiCode === "SELLER_CONTACT_UNAVAILABLE") {
      return t("err.sellerContactUnavailable");
    }
    if (error.status === 429 || error.code === "RATE_LIMITED") {
      const seconds = error.retryAfterSeconds;
      if (typeof seconds === "number" && seconds > 0) {
        return t("err.contactRateLimitedRetry").replace(
          "{minutes}",
          String(Math.max(1, Math.ceil(seconds / 60)))
        );
      }
      return t("err.contactRateLimited");
    }
  }
  return getUserFriendlyErrorMessage(error, lang);
}

export function useRevealContact(listingId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (channel: ContactChannel) =>
      discoveryApi.revealContact(listingId, channel),
    meta: { skipGlobalErrorToast: true },
    onError: (error) => {
      // Blocked from another device: show the blocked state.
      if (isAppError(error) && error.apiCode === "SELLER_BLOCKED_BY_YOU") {
        void queryClient.invalidateQueries({
          queryKey: listingsKeys.publicDetail(listingId),
        });
      }
    },
  });
}
