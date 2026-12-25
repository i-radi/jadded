"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { buttonVariants } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import {
  PublicListingCard,
  PublicListingGridSkeleton,
} from "@/features/listings/components/public-listing-card";
import { useListingsFeed } from "@/features/listings/hooks/use-discovery";
import { getTotalPages } from "@/features/listings/utils/discovery-utils";
import type {
  PagedResult,
  PublicFeedQuery,
  PublicListingSummary,
} from "@/features/listings/types";

interface LandingListingsProps {
  query: PublicFeedQuery;
  initialData?: PagedResult<PublicListingSummary>;
  isAuthenticated: boolean;
  /** Path of the landing page, for the `?page=` links. */
  basePath: string;
}

/** The cards of a category / area page, with real links between pages. */
export function LandingListings({
  query,
  initialData,
  isAuthenticated,
  basePath,
}: LandingListingsProps) {
  const { lang, t } = useI18n();
  const feed = useListingsFeed(
    query,
    isAuthenticated ? "member" : "guest",
    true,
    initialData
  );

  if (feed.isPending) return <PublicListingGridSkeleton />;
  if (feed.isError) {
    return (
      <ErrorState
        title={t("discover.errorTitle")}
        description={getUserFriendlyErrorMessage(feed.error, lang)}
        onRetry={() => feed.refetch()}
      />
    );
  }
  if (feed.data.items.length === 0) {
    return (
      <EmptyState
        title={t("discover.emptyTitle")}
        description={t("discover.emptyDesc")}
      />
    );
  }

  const totalPages = getTotalPages(feed.data.totalCount, query.pageSize);
  const href = (page: number) =>
    page <= 1 ? basePath : `${basePath}?page=${page}`;
  const linkClass = buttonVariants({
    variant: "outline",
    size: "sm",
    className: "min-h-11",
  });

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {feed.data.items.map((listing) => (
          <PublicListingCard
            key={listing.id}
            listing={listing}
            isAuthenticated={isAuthenticated}
          />
        ))}
      </div>
      {totalPages > 1 ? (
        <nav
          aria-label={t("discover.paginationLabel")}
          className="flex items-center justify-center gap-3 pt-2"
        >
          {query.page > 1 ? (
            <Link href={href(query.page - 1)} className={linkClass} rel="prev">
              <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
              {t("listings.prevPage")}
            </Link>
          ) : null}
          <span className="text-xs text-muted-foreground" dir="ltr">
            {query.page} / {totalPages}
          </span>
          {query.page < totalPages ? (
            <Link href={href(query.page + 1)} className={linkClass} rel="next">
              {t("listings.nextPage")}
              <ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}
