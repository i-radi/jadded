"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Ban,
  ClipboardList,
  Eye,
  Flag,
  MapPin,
  Pencil,
  Sparkles,
  Store,
  Truck,
  User,
  Video,
} from "lucide-react";
import { ErrorState } from "@/components/shared/error-state";
import { ListingVideoPlayer } from "@/components/shared/listing-video-player";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { isAppError } from "@/lib/errors/app-error";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import { useI18n } from "@/hooks/use-i18n";
import { usePublicConfig } from "@/hooks/use-public-config";
import { BlockSellerDialog } from "@/features/listings/components/block-seller-dialog";
import { FavoriteButton } from "@/features/listings/components/favorite-button";
import { ListingContactCard } from "@/features/listings/components/listing-contact-card";
import { ListingGallery } from "@/features/listings/components/listing-gallery";
import { ListingNotFound } from "@/features/listings/components/listing-not-found";
import { ListingShareActions } from "@/features/listings/components/listing-share-actions";
import { ReportListingDialog } from "@/features/listings/components/report-listing-dialog";
import {
  redirectToLogin,
  usePublicListing,
} from "@/features/listings/hooks/use-discovery";
import { useUnblockUser } from "@/features/listings/hooks/use-blocks";
import { useListingCategories } from "@/features/listings/hooks/use-listings";
import {
  findCategoryById,
  formatPriceEgp,
  getConditionLabelKey,
  getSellerBadge,
  parseCategoryAttributeFields,
  parseListingAttributes,
} from "@/features/listings/utils/discovery-utils";
import type {
  ListingCondition,
  PublicListingDetail,
} from "@/features/listings/types";
import type { WebTranslationKey } from "@/lib/i18n";
import { formatDate, formatNumber } from "@/lib/i18n/format";

const CONDITION_DESC_KEYS: Record<ListingCondition, WebTranslationKey> = {
  NewSealed: "listings.condNewSealedDesc",
  LikeNew: "listings.condLikeNewDesc",
  UsedGood: "listings.condUsedGoodDesc",
  NeedsMaintenance: "listings.condNeedsMaintenanceDesc",
};

interface ListingDetailViewProps {
  listingId: string;
  /** Server-fetched detail (one view increment per page open). */
  initialListing?: PublicListingDetail;
  isAuthenticated: boolean;
}

export function ListingDetailSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-5" aria-hidden="true">
      <div className="space-y-4 lg:col-span-3">
        <div className="aspect-[4/3] w-full animate-pulse rounded-xl border border-border bg-muted/60" />
        <div className="h-40 animate-pulse rounded-xl border border-border bg-muted/40" />
      </div>
      <div className="space-y-4 lg:col-span-2">
        <div className="h-36 animate-pulse rounded-xl border border-border bg-muted/40" />
        <div className="h-28 animate-pulse rounded-xl border border-border bg-muted/40" />
        <div className="h-44 animate-pulse rounded-xl border border-border bg-muted/40" />
      </div>
    </div>
  );
}

function formatMonthYear(iso: string, lang: "ar" | "en"): string {
  return formatDate(iso, lang, { year: "numeric", month: "long" });
}

/**
 * Public listing detail (STORY-023/024/029): gallery, structured condition
 * card, category attributes, seller card, contact CTA, favorite, share, report.
 */
export function ListingDetailView({
  listingId,
  initialListing,
  isAuthenticated,
}: ListingDetailViewProps) {
  const { lang, t } = useI18n();
  const { paidPlansEnabled } = usePublicConfig();
  const [reportOpen, setReportOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const unblockMutation = useUnblockUser();
  const { data: listing, isPending, isError, error, refetch } = usePublicListing(
    listingId,
    initialListing
  );
  const { data: categories } = useListingCategories();

  if (isPending) return <ListingDetailSkeleton />;

  if (isError || !listing) {
    if (isAppError(error) && error.status === 404) {
      return <ListingNotFound />;
    }
    return (
      <ErrorState
        title={t("listingDetail.errorTitle")}
        description={getUserFriendlyErrorMessage(error, lang)}
        onRetry={() => refetch()}
      />
    );
  }

  const sellerBadge = getSellerBadge(
    listing.seller.accountType,
    listing.seller.isVerifiedMerchant
  );
  const isMerchant = listing.seller.accountType === "Merchant";
  const sellerName =
    isMerchant && listing.seller.showroomName
      ? listing.seller.showroomName
      : listing.seller.displayName;
  const category = findCategoryById(categories, listing.categoryId);
  const attributes = parseListingAttributes(
    listing.attributesJson,
    parseCategoryAttributeFields(category?.attributeSchemaJson),
    lang,
    { yes: t("listingDetail.yes"), no: t("listingDetail.no") }
  );
  const categoryName =
    lang === "ar" ? listing.categoryNameAr : listing.categoryNameEn;
  const locationName =
    lang === "ar"
      ? `${listing.districtNameAr}${t("common.listSeparator")} ${listing.governorateNameAr}`
      : `${listing.districtNameEn}, ${listing.governorateNameEn}`;
  const memberSince = formatMonthYear(listing.seller.memberSince, lang);
  const needsMaintenance = listing.condition === "NeedsMaintenance";

  return (
    <div className="space-y-5">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-primary max-md:min-h-11"
      >
        <ArrowRight className="size-4 rotate-180 rtl:rotate-0" aria-hidden="true" />
        {t("listingDetail.backToFeed")}
      </Link>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="min-w-0 space-y-5 lg:col-span-3">
          <ListingGallery photos={listing.photos} title={listing.title} />
          {listing.hasVideo ? (
            <ListingVideoPlayer
              key={listing.id}
              listingId={listing.id}
              title={listing.title}
            />
          ) : null}

          <section
            aria-labelledby="condition-card-title"
            className="space-y-4 rounded-xl border border-border bg-card p-4 text-start shadow-xs"
          >
            <h2
              id="condition-card-title"
              className="flex items-center gap-2 text-base font-semibold"
            >
              <ClipboardList className="size-4 text-primary" aria-hidden="true" />
              {t("listingDetail.conditionCardTitle")}
            </h2>

            <div className="flex flex-wrap items-start gap-3">
              <Badge
                variant={needsMaintenance ? "warning" : "success"}
                className="px-3 py-1 text-sm"
              >
                {t(getConditionLabelKey(listing.condition))}
              </Badge>
              <p className="flex-1 text-sm text-muted-foreground">
                {t(CONDITION_DESC_KEYS[listing.condition])}
              </p>
            </div>

            {listing.defectDescription ? (
              <Alert variant="warning" className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <AlertDescription className="min-w-0 space-y-1 opacity-100">
                  <p className="font-semibold">
                    {t("listingDetail.defectTitle")}
                  </p>
                  <p className="whitespace-pre-line break-words">
                    {listing.defectDescription}
                  </p>
                </AlertDescription>
              </Alert>
            ) : null}

            {attributes.length > 0 ? (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">
                  {t("listings.attributesTitle")}
                </h3>
                <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                  {attributes.map((row) => (
                    <div
                      key={row.key}
                      className="flex items-baseline justify-between gap-3 border-b border-border/60 pb-1.5 text-sm"
                    >
                      <dt className="text-muted-foreground">{row.label}</dt>
                      <dd className="min-w-0 break-words font-medium text-foreground">
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}
          </section>

          <section
            aria-labelledby="description-title"
            className="space-y-2 rounded-xl border border-border bg-card p-4 text-start shadow-xs"
          >
            <h2 id="description-title" className="text-base font-semibold">
              {t("listings.descriptionLabel")}
            </h2>
            <p className="text-sm leading-relaxed break-words whitespace-pre-line text-foreground/90">
              {listing.description}
            </p>
          </section>
        </div>

        <div className="min-w-0 space-y-4 lg:col-span-2">
          <section className="space-y-3 rounded-xl border border-border bg-card p-4 text-start shadow-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {paidPlansEnabled && listing.isFeatured ? (
                <Badge
                  variant="warning"
                  className="gap-1 bg-warning text-warning-foreground dark:text-warning-foreground"
                >
                  <Sparkles className="size-3" aria-hidden="true" />
                  {t("discover.featured")}
                </Badge>
              ) : null}
              <Badge variant="secondary">{categoryName}</Badge>
              {listing.hasVideo ? (
                <Badge variant="outline" className="gap-1">
                  <Video className="size-3" aria-hidden="true" />
                  {t("video.badge")}
                </Badge>
              ) : null}
            </div>

            <h1 className="break-words text-xl leading-snug font-bold tracking-tight sm:text-2xl">
              {listing.title}
            </h1>

            <p className="flex flex-wrap items-baseline gap-x-2 text-2xl font-bold text-primary">
              <span dir="ltr">{formatPriceEgp(listing.priceEgp)}</span>
              <span className="text-base font-semibold">
                {t("adminCategories.egp")}
              </span>
              {listing.isNegotiable ? (
                <span className="text-sm font-normal text-muted-foreground">
                  {t("discover.negotiable")}
                </span>
              ) : null}
            </p>

            <ul className="space-y-1.5 text-sm text-muted-foreground">
              <li className="flex items-center gap-2">
                <MapPin className="size-4 shrink-0" aria-hidden="true" />
                {locationName}
              </li>
              {listing.hasDelivery ? (
                <li className="flex items-center gap-2">
                  <Truck
                    className="size-4 shrink-0 rtl:-scale-x-100"
                    aria-hidden="true"
                  />
                  {t("listings.hasDeliveryLabel")}
                </li>
              ) : null}
              <li className="flex items-center gap-2">
                <Eye className="size-4 shrink-0" aria-hidden="true" />
                {t("listingDetail.viewCount").replace(
                  "{count}",
                  formatNumber(listing.viewCount, lang)
                )}
              </li>
            </ul>

            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
              <FavoriteButton
                listingId={listing.id}
                isFavorite={listing.isFavorite}
                isAuthenticated={isAuthenticated}
                variant="inline"
              />
              <ListingShareActions
                listingId={listing.id}
                title={listing.title}
                priceEgp={listing.priceEgp}
              />
            </div>
          </section>

          <section
            aria-labelledby="seller-card-title"
            className="space-y-3 rounded-xl border border-border bg-card p-4 text-start shadow-xs"
          >
            <h2 id="seller-card-title" className="text-sm font-semibold text-muted-foreground">
              {t("listingDetail.sellerTitle")}
            </h2>
            <div className="flex items-center gap-3">
              {listing.seller.avatarUrl ? (
                <UserAvatar
                  name={sellerName}
                  avatarUrl={listing.seller.avatarUrl}
                  size="md"
                />
              ) : (
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  {isMerchant ? (
                    <Store className="size-5" aria-hidden="true" />
                  ) : (
                    <User className="size-5" aria-hidden="true" />
                  )}
                </span>
              )}
              <div className="min-w-0 space-y-1">
                <p className="truncate font-semibold text-foreground">
                  {sellerName}
                </p>
                <Badge variant={sellerBadge.variant} className="gap-1">
                  {listing.seller.isVerifiedMerchant && isMerchant ? (
                    <BadgeCheck className="size-3" aria-hidden="true" />
                  ) : null}
                  {t(sellerBadge.labelKey)}
                </Badge>
              </div>
            </div>
            {memberSince ? (
              <p className="text-xs text-muted-foreground">
                {t("listingDetail.memberSince").replace("{date}", memberSince)}
              </p>
            ) : null}
          </section>

          {listing.isOwner ? (
            <Alert className="flex flex-wrap items-center justify-between gap-3">
              <AlertDescription>
                {t("listingDetail.ownerNotice")}
              </AlertDescription>
              <Link
                href={`/my-listings/${listing.id}/edit`}
                className={buttonVariants({ size: "sm", variant: "outline" })}
              >
                <Pencil className="size-3.5" aria-hidden="true" />
                {t("listings.editBtn")}
              </Link>
            </Alert>
          ) : (
            <>
              {listing.isSellerBlocked ? (
                <Alert
                  variant="warning"
                  className="flex flex-wrap items-center justify-between gap-3"
                >
                  <AlertDescription className="opacity-100">
                    {t("blocks.banner")}
                  </AlertDescription>
                  <Button
                    variant="outline"
                    className="min-h-11"
                    disabled={unblockMutation.isPending}
                    onClick={() => unblockMutation.mutate(listing.seller.id)}
                  >
                    {t("blocks.unblockBtn")}
                  </Button>
                </Alert>
              ) : (
                <ListingContactCard
                  listingId={listing.id}
                  categoryId={listing.categoryId}
                  isAuthenticated={isAuthenticated}
                />
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="ghost"
                  className="min-h-11 text-muted-foreground hover:text-destructive"
                  onClick={() => {
                    if (!isAuthenticated) {
                      redirectToLogin();
                      return;
                    }
                    setReportOpen(true);
                  }}
                >
                  <Flag className="size-3.5" aria-hidden="true" />
                  {t("listings.report.title")}
                </Button>
                {!listing.isSellerBlocked ? (
                  <Button
                    variant="ghost"
                    className="min-h-11 text-muted-foreground hover:text-destructive"
                    onClick={() => {
                      if (!isAuthenticated) {
                        redirectToLogin();
                        return;
                      }
                      setBlockOpen(true);
                    }}
                  >
                    <Ban className="size-3.5" aria-hidden="true" />
                    {t("blocks.blockBtn")}
                  </Button>
                ) : null}
              </div>
            </>
          )}
        </div>
      </div>

      <ReportListingDialog
        listingId={listing.id}
        open={reportOpen}
        onOpenChange={setReportOpen}
      />
      {blockOpen ? (
        <BlockSellerDialog
          sellerId={listing.seller.id}
          sellerName={sellerName}
          onClose={() => setBlockOpen(false)}
          onReport={() => {
            setBlockOpen(false);
            setReportOpen(true);
          }}
        />
      ) : null}
    </div>
  );
}
