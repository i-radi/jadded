"use client";

import { ThumbnailImage } from "@/components/shared/thumbnail-image";
import Link from "next/link";
import { ImageOff, MapPin, Navigation, Sparkles, Truck, Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/hooks/use-i18n";
import { usePublicConfig } from "@/hooks/use-public-config";
import { resolveListingMediaUrl } from "@/features/listings/api/listings-api";
import { FavoriteButton } from "@/features/listings/components/favorite-button";
import {
  buildListingPath,
  formatDistanceBadge,
  formatPriceEgp,
  getConditionLabelKey,
  getSellerBadge,
} from "@/features/listings/utils/discovery-utils";
import type { PublicListingSummary } from "@/features/listings/types";

interface PublicListingCardProps {
  listing: PublicListingSummary;
  isAuthenticated: boolean;
}

export function PublicListingCard({
  listing,
  isAuthenticated,
}: PublicListingCardProps) {
  const { lang, t } = useI18n();
  const { paidPlansEnabled } = usePublicConfig();
  const sellerBadge = getSellerBadge(
    listing.sellerAccountType,
    listing.sellerIsVerifiedMerchant
  );
  const distanceLabel = formatDistanceBadge(listing.distanceKm, t);
  const districtName =
    lang === "ar" ? listing.districtNameAr : listing.districtNameEn;
  const categoryName =
    lang === "ar" ? listing.categoryNameAr : listing.categoryNameEn;

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-xs transition-shadow hover:shadow-md">
      <Link
        href={buildListingPath(listing.id)}
        className="flex flex-1 flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
          {listing.coverPhotoUrl ? (
            <ThumbnailImage
              thumbnailSrc={
                listing.coverThumbnailUrl ? resolveListingMediaUrl(listing.coverThumbnailUrl) : null
              }
              src={resolveListingMediaUrl(listing.coverPhotoUrl)}
              alt={listing.title}
              loading="lazy"
              className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex size-full flex-col items-center justify-center gap-1.5 text-xs text-muted-foreground">
              <ImageOff className="size-6" aria-hidden="true" />
              <span>{categoryName}</span>
            </div>
          )}

          {paidPlansEnabled && listing.isFeatured ? (
            <Badge
              variant="warning"
              className="absolute start-2 top-2 gap-1 bg-warning text-warning-foreground shadow-xs dark:text-warning-foreground"
            >
              <Sparkles className="size-3" aria-hidden="true" />
              {t("discover.featured")}
            </Badge>
          ) : null}

          {listing.hasVideo ? (
            <span className="absolute end-2 bottom-2 inline-flex items-center gap-1 rounded-full border border-border bg-background/90 px-2 py-0.5 text-[11px] font-medium text-foreground shadow-xs backdrop-blur-xs">
              <Video className="size-3 text-primary" aria-hidden="true" />
              {t("video.badge")}
            </span>
          ) : null}

          {distanceLabel ? (
            <span className="absolute start-2 bottom-2 inline-flex items-center gap-1 rounded-full border border-border bg-background/90 px-2 py-0.5 text-[11px] font-medium text-foreground shadow-xs backdrop-blur-xs">
              <Navigation className="size-3 text-primary" aria-hidden="true" />
              {distanceLabel}
            </span>
          ) : null}
        </div>

        <div className="flex flex-1 flex-col gap-2 p-3 text-start">
          <h3 className="line-clamp-2 min-h-10 break-words text-sm leading-5 font-semibold text-foreground">
            {listing.title}
          </h3>

          <p className="flex flex-wrap items-baseline gap-x-1.5 text-lg font-bold text-primary">
            <span dir="ltr">{formatPriceEgp(listing.priceEgp)}</span>
            <span className="text-sm font-semibold">
              {t("adminCategories.egp")}
            </span>
            {listing.isNegotiable ? (
              <span className="text-xs font-normal text-muted-foreground">
                {t("discover.negotiable")}
              </span>
            ) : null}
          </p>

          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline">
              {t(getConditionLabelKey(listing.condition))}
            </Badge>
            <Badge variant={sellerBadge.variant}>
              {t(sellerBadge.labelKey)}
            </Badge>
          </div>

          <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5" aria-hidden="true" />
              {districtName}
            </span>
            {listing.hasDelivery ? (
              <span className="inline-flex items-center gap-1">
                <Truck className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
                {t("discover.delivery")}
              </span>
            ) : null}
          </div>
        </div>
      </Link>

      <FavoriteButton
        listingId={listing.id}
        isFavorite={listing.isFavorite}
        isAuthenticated={isAuthenticated}
        className="absolute end-2 top-2 z-10"
      />
    </article>
  );
}

export function PublicListingCardSkeleton() {
  return (
    <div
      className="flex flex-col overflow-hidden rounded-xl border border-border bg-card"
      aria-hidden="true"
    >
      <div className="aspect-[4/3] w-full animate-pulse bg-muted" />
      <div className="space-y-2.5 p-3">
        <div className="h-4 w-4/5 animate-pulse rounded bg-muted" />
        <div className="h-5 w-2/5 animate-pulse rounded bg-muted" />
        <div className="flex gap-1.5">
          <div className="h-5 w-16 animate-pulse rounded-full bg-muted" />
          <div className="h-5 w-24 animate-pulse rounded-full bg-muted" />
        </div>
        <div className="h-3 w-1/3 animate-pulse rounded bg-muted" />
      </div>
    </div>
  );
}

export function PublicListingGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, index) => (
        <PublicListingCardSkeleton key={index} />
      ))}
    </div>
  );
}
