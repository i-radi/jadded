"use client";

import { useState } from "react";
import Link from "next/link";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import { useI18n } from "@/hooks/use-i18n";
import { FeedPagination } from "@/features/listings/components/feed-pagination";
import {
  PublicListingCard,
  PublicListingGridSkeleton,
} from "@/features/listings/components/public-listing-card";
import { useFavoriteListings } from "@/features/listings/hooks/use-discovery";
import { getTotalPages } from "@/features/listings/utils/discovery-utils";

/** Signed-in favorites page (STORY-029). The heart on each card removes it. */
export function FavoritesView() {
  const { lang, t } = useI18n();
  const [page, setPage] = useState(1);
  const favorites = useFavoriteListings(page);

  const items = favorites.data?.items ?? [];
  const totalPages = getTotalPages(
    favorites.data?.totalCount ?? 0,
    favorites.data?.pageSize ?? 1
  );

  return (
    <div className="space-y-6">
      <div className="text-start">
        <h1 className="text-2xl font-bold tracking-tight">
          {t("favorites.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("favorites.subtitle")}
        </p>
      </div>

      {favorites.isPending ? (
        <PublicListingGridSkeleton count={4} />
      ) : favorites.isError ? (
        <ErrorState
          title={t("favorites.errorTitle")}
          description={getUserFriendlyErrorMessage(favorites.error, lang)}
          onRetry={() => favorites.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title={t("favorites.emptyTitle")}
          description={t("favorites.emptyDesc")}
          action={
            page > 1 ? (
              <button
                type="button"
                className={buttonVariants({ variant: "outline", size: "sm" })}
                onClick={() => setPage(1)}
              >
                {t("listings.prevPage")}
              </button>
            ) : (
              <Link href="/" className={buttonVariants({ size: "sm" })}>
                {t("favorites.browseCta")}
              </Link>
            )
          }
        />
      ) : (
        <>
          <div
            className={cn(
              "grid grid-cols-1 gap-4 transition-opacity sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
              favorites.isPlaceholderData ? "opacity-60" : ""
            )}
          >
            {items.map((listing) => (
              <PublicListingCard
                key={listing.id}
                listing={{ ...listing, isFavorite: true }}
                isAuthenticated
              />
            ))}
          </div>
          <FeedPagination
            page={page}
            totalPages={totalPages}
            disabled={favorites.isPlaceholderData}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
