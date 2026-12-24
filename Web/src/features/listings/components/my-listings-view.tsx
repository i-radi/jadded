"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Info,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { isAppError } from "@/lib/errors/app-error";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import { useI18n } from "@/hooks/use-i18n";
import { usePublicConfig } from "@/hooks/use-public-config";
import { resolveListingMediaUrl } from "@/features/listings/api/listings-api";
import {
  useBoostListing,
  useDeleteListing,
  useMarkListingSold,
  useMyListings,
  useReactivateListing,
  useRenewListing,
  useSellerQuota,
} from "@/features/listings/hooks/use-listings";
import type {
  ListingCondition,
  ListingStatus,
  SellerListingSummary,
} from "@/features/listings/types";
import {
  isPastExpiry,
  isQuotaExhausted,
  resolveDisplayStatus,
  resolveFeaturedUntil,
} from "@/features/listings/utils/seller-utils";

const STATUS_FILTERS: {
  value: ListingStatus | "ALL";
  labelKey:
    | "listings.statusAll"
    | "listings.statusPendingReview"
    | "listings.statusApproved"
    | "listings.statusNeedsRevision"
    | "listings.statusSold"
    | "listings.statusExpired"
    | "listings.statusRejected"
    | "listings.statusSuspended";
}[] = [
  { value: "ALL", labelKey: "listings.statusAll" },
  { value: "PendingReview", labelKey: "listings.statusPendingReview" },
  { value: "Approved", labelKey: "listings.statusApproved" },
  { value: "NeedsRevision", labelKey: "listings.statusNeedsRevision" },
  { value: "Sold", labelKey: "listings.statusSold" },
  { value: "Expired", labelKey: "listings.statusExpired" },
  { value: "Rejected", labelKey: "listings.statusRejected" },
  { value: "SuspendedByReports", labelKey: "listings.statusSuspended" },
];

function getStatusBadgeProps(status: ListingStatus): {
  variant: "default" | "secondary" | "destructive" | "outline";
  labelKey:
    | "listings.statusDraft"
    | "listings.statusPendingReview"
    | "listings.statusApproved"
    | "listings.statusNeedsRevision"
    | "listings.statusRejected"
    | "listings.statusSold"
    | "listings.statusExpired"
    | "listings.statusSuspended";
} {
  switch (status) {
    case "Approved":
      return { variant: "default", labelKey: "listings.statusApproved" };
    case "PendingReview":
      return { variant: "secondary", labelKey: "listings.statusPendingReview" };
    case "NeedsRevision":
      return { variant: "outline", labelKey: "listings.statusNeedsRevision" };
    case "Sold":
      return { variant: "secondary", labelKey: "listings.statusSold" };
    case "Expired":
      return { variant: "outline", labelKey: "listings.statusExpired" };
    case "Rejected":
    case "SuspendedByReports":
      return {
        variant: "destructive",
        labelKey:
          status === "Rejected"
            ? "listings.statusRejected"
            : "listings.statusSuspended",
      };
    case "Draft":
    default:
      return { variant: "outline", labelKey: "listings.statusDraft" };
  }
}

function getConditionLabelKey(
  condition: ListingCondition
):
  | "listings.condNewSealed"
  | "listings.condLikeNew"
  | "listings.condUsedGood"
  | "listings.condNeedsMaintenance" {
  switch (condition) {
    case "NewSealed":
      return "listings.condNewSealed";
    case "LikeNew":
      return "listings.condLikeNew";
    case "NeedsMaintenance":
      return "listings.condNeedsMaintenance";
    case "UsedGood":
    default:
      return "listings.condUsedGood";
  }
}

export function MyListingsView() {
  const { lang, t } = useI18n();
  const { paidPlansEnabled } = usePublicConfig();
  const [statusFilter, setStatusFilter] = useState<ListingStatus | "ALL">(
    "ALL"
  );
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [confirmAction, setConfirmAction] = useState<{
    type: "sold" | "delete" | "boost";
    item: SellerListingSummary;
  } | null>(null);
  // Boosts made in this session, keyed by listing id -> featuredUntil.
  const [sessionBoosts, setSessionBoosts] = useState<Record<string, string>>(
    {}
  );
  const [boostError, setBoostError] = useState<{
    message: string;
    showPricingLink: boolean;
  } | null>(null);

  const { data: quota } = useSellerQuota();
  const { data, isLoading, isError, refetch } = useMyListings({
    page,
    pageSize: 12,
    status: statusFilter === "ALL" ? undefined : statusFilter,
    search: search.trim() || undefined,
  });

  const markSoldMutation = useMarkListingSold();
  const renewMutation = useRenewListing();
  const reactivateMutation = useReactivateListing();
  const deleteMutation = useDeleteListing();
  const boostMutation = useBoostListing();
  const quotaFull = isQuotaExhausted(quota);
  const isConfirmBusy =
    markSoldMutation.isPending ||
    deleteMutation.isPending ||
    boostMutation.isPending;

  const closeConfirm = () => {
    setConfirmAction(null);
    setBoostError(null);
  };

  const handleConfirm = async () => {
    if (!confirmAction) return;
    if (confirmAction.type === "boost") {
      setBoostError(null);
      try {
        const result = await boostMutation.mutateAsync(confirmAction.item.id);
        setSessionBoosts((prev) => ({
          ...prev,
          [result.listingId]: result.featuredUntil,
        }));
        toast.success(
          t("toast.listingBoosted")
            .replace(
              "{date}",
              new Date(result.featuredUntil).toLocaleDateString()
            )
            .replace("{count}", String(result.boostsRemaining))
        );
        closeConfirm();
      } catch (error) {
        setBoostError({
          message: getUserFriendlyErrorMessage(error, lang),
          showPricingLink:
            isAppError(error) && error.apiCode === "BOOST_NOT_AVAILABLE",
        });
      }
      return;
    }

    try {
      if (confirmAction.type === "sold") {
        await markSoldMutation.mutateAsync(confirmAction.item.id);
      } else {
        await deleteMutation.mutateAsync(confirmAction.item.id);
      }
      closeConfirm();
    } catch {
      // The mutation hooks already toast the localized error.
    }
  };

  const items = data?.items ?? [];
  const totalPages = data?.totalPages ?? 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="text-start">
          <h1 className="text-2xl font-bold tracking-tight">
            {t("listings.myListingsTitle")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("listings.myListingsSubtitle")}
          </p>
        </div>
        <Link href="/sell" className={buttonVariants({ size: "sm" })}>
          <Plus className="size-4" />
          <span>{t("nav.sell")}</span>
        </Link>
      </div>

      {quota ? (
        <Alert variant={quotaFull ? "destructive" : "default"}>
          <Info className="size-4" />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {quota.maxActiveListings === null
                ? t("listings.quotaBannerUnlimited").replace(
                    "{active}",
                    String(quota.activeListingsCount)
                  )
                : t("listings.quotaBanner")
                    .replace("{active}", String(quota.activeListingsCount))
                    .replace("{max}", String(quota.maxActiveListings))}
            </span>
            {quotaFull ? (
              <span className="flex flex-wrap items-center gap-2 font-medium">
                {quota.maxActiveListings === null
                  ? t("listings.quotaReached")
                  : t("listings.quotaReachedLimit").replace(
                      "{max}",
                      String(quota.maxActiveListings)
                    )}
                {paidPlansEnabled ? (
                  <Link
                    href="/pricing"
                    className={buttonVariants({ size: "sm", variant: "outline" })}
                  >
                    {t("listings.boostUpgradeCta")}
                  </Link>
                ) : null}
              </span>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((chip) => {
            const active = statusFilter === chip.value;
            return (
              <button
                key={chip.value}
                type="button"
                onClick={() => {
                  setStatusFilter(chip.value);
                  setPage(1);
                }}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground hover:bg-muted"
                }`}
              >
                {t(chip.labelKey)}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={t("listings.searchMyPlaceholder")}
            className="ps-9"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="h-72 animate-pulse rounded-xl border border-border bg-muted/40" />
          <div className="h-72 animate-pulse rounded-xl border border-border bg-muted/40" />
          <div className="h-72 animate-pulse rounded-xl border border-border bg-muted/40" />
        </div>
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          title={t("listings.emptyTitle")}
          description={t("listings.emptyDesc")}
          action={
            <Link href="/sell" className={buttonVariants({ size: "sm" })}>
              <Plus className="size-4" />
              <span>{t("nav.sell")}</span>
            </Link>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => {
              const displayStatus = resolveDisplayStatus(item);
              const statusProps = getStatusBadgeProps(displayStatus);
              // Expired listings must be renewed before they can be edited.
              const canEdit =
                !item.canResubmit &&
                (displayStatus === "PendingReview" ||
                  displayStatus === "NeedsRevision" ||
                  displayStatus === "Approved");
              const canMarkSold = displayStatus === "Approved";
              const canDelete = item.status !== "SuspendedByReports";
              const featuredUntil = paidPlansEnabled
                ? resolveFeaturedUntil(item, sessionBoosts)
                : null;
              const canBoost =
                paidPlansEnabled &&
                displayStatus === "Approved" &&
                !featuredUntil;

              return (
                <Card
                  key={item.id}
                  className="flex flex-col overflow-hidden border-border"
                >
                  <div className="aspect-[16/10] w-full overflow-hidden bg-muted">
                    {item.coverPhotoUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element -- Dynamic R2/proxy listing image */
                      <img
                        src={resolveListingMediaUrl(item.coverPhotoUrl)}
                        alt={item.title}
                        className="size-full object-cover"
                      />
                    ) : (
                      <div className="flex size-full items-center justify-center text-xs text-muted-foreground">
                        {lang === "ar"
                          ? item.categoryNameAr
                          : item.categoryNameEn}
                      </div>
                    )}
                  </div>

                  <CardHeader className="space-y-2 pb-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant={statusProps.variant}>
                        {t(statusProps.labelKey)}
                      </Badge>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {featuredUntil ? (
                          <Badge className="gap-1">
                            <Sparkles className="size-3" />
                            {t("listings.featuredBadge")}
                          </Badge>
                        ) : null}
                        <Badge variant="outline">
                          {t(getConditionLabelKey(item.condition))}
                        </Badge>
                      </div>
                    </div>
                    <CardTitle className="line-clamp-1 text-base">
                      {item.title}
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="flex-1 space-y-2 text-start text-sm">
                    <p dir="ltr" className="font-mono text-base font-bold text-primary">
                      {item.priceEgp.toLocaleString()} {t("adminCategories.egp")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {lang === "ar" ? item.categoryNameAr : item.categoryNameEn}{" "}
                      •{" "}
                      {lang === "ar" ? item.districtNameAr : item.districtNameEn}
                    </p>

                    {(item.status === "NeedsRevision" ||
                      item.status === "Rejected") &&
                    item.moderationNote ? (
                      <Alert variant="destructive" className="py-2">
                        <AlertDescription className="text-xs">
                          <strong>{t("listings.revisionNoteLabel")}</strong>{" "}
                          {item.moderationNote}
                        </AlertDescription>
                      </Alert>
                    ) : null}

                    {item.expiresAt ? (
                      <p className="text-xs text-muted-foreground">
                        {isPastExpiry(item.expiresAt)
                          ? t("listings.expiredOn")
                          : t("listings.expiresOn")}{" "}
                        <span dir="ltr">
                          {new Date(item.expiresAt).toLocaleDateString()}
                        </span>
                      </p>
                    ) : null}
                    {featuredUntil ? (
                      <p className="text-xs font-medium text-primary">
                        {t("listings.featuredUntil")}{" "}
                        <span dir="ltr">
                          {new Date(featuredUntil).toLocaleDateString()}
                        </span>
                      </p>
                    ) : null}
                    {item.soldAt ? (
                      <p className="text-xs text-muted-foreground">
                        {t("listings.soldOn")}{" "}
                        <span dir="ltr">
                          {new Date(item.soldAt).toLocaleDateString()}
                        </span>
                      </p>
                    ) : null}
                  </CardContent>

                  <CardFooter className="flex flex-wrap gap-2 border-t border-border pt-3">
                    {canEdit ? (
                      <Link
                        href={`/my-listings/${item.id}/edit`}
                        className={buttonVariants({
                          size: "sm",
                          variant: "outline",
                        })}
                      >
                        <Pencil className="size-3.5" />
                        <span>{t("listings.editBtn")}</span>
                      </Link>
                    ) : null}

                    {item.canResubmit ? (
                      <Link
                        href={`/my-listings/${item.id}/edit`}
                        className={buttonVariants({ size: "sm" })}
                      >
                        <Pencil className="size-3.5" />
                        <span>{t("listings.editResubmitBtn")}</span>
                      </Link>
                    ) : null}

                    {item.canRenew ? (
                      <Button
                        size="sm"
                        disabled={renewMutation.isPending}
                        onClick={() => renewMutation.mutate(item.id)}
                      >
                        <RefreshCw className="size-3.5" />
                        {t("listings.renewBtn")}
                      </Button>
                    ) : null}

                    {item.canReactivate ? (
                      <Button
                        size="sm"
                        disabled={reactivateMutation.isPending}
                        onClick={() => reactivateMutation.mutate(item.id)}
                      >
                        <RotateCcw className="size-3.5" />
                        {t("listings.reactivateBtn")}
                      </Button>
                    ) : null}

                    {canBoost ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={boostMutation.isPending}
                        onClick={() => {
                          setBoostError(null);
                          setConfirmAction({ type: "boost", item });
                        }}
                      >
                        <Sparkles className="size-3.5" />
                        {t("listings.boostBtn")}
                      </Button>
                    ) : null}

                    {canMarkSold ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={markSoldMutation.isPending}
                        onClick={() =>
                          setConfirmAction({ type: "sold", item })
                        }
                      >
                        <CheckCircle2 className="size-3.5" />
                        {t("listings.markSoldBtn")}
                      </Button>
                    ) : null}

                    {canDelete ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        disabled={deleteMutation.isPending}
                        onClick={() =>
                          setConfirmAction({ type: "delete", item })
                        }
                      >
                        <Trash2 className="size-3.5" />
                        {t("listings.deleteBtn")}
                      </Button>
                    ) : null}
                  </CardFooter>
                </Card>
              );
            })}
          </div>

          {totalPages > 1 ? (
            <div className="flex items-center justify-center gap-3 pt-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                {t("listings.prevPage")}
              </Button>
              <span className="text-xs text-muted-foreground" dir="ltr">
                {page} / {totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                {t("listings.nextPage")}
              </Button>
            </div>
          ) : null}
        </>
      )}

      {confirmAction && (paidPlansEnabled || confirmAction.type !== "boost") ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <Card className="w-full max-w-md border-border shadow-lg">
            <CardHeader>
              <CardTitle>
                {confirmAction.type === "sold"
                  ? t("listings.confirmMarkSoldTitle")
                  : confirmAction.type === "boost"
                    ? t("listings.confirmBoostTitle")
                    : t("listings.confirmDeleteTitle")}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              <p className="mb-2 font-medium text-foreground">
                {confirmAction.item.title}
              </p>
              <p>
                {confirmAction.type === "sold"
                  ? t("listings.confirmMarkSoldDesc")
                  : confirmAction.type === "boost"
                    ? t("listings.confirmBoostDesc")
                    : t("listings.confirmDeleteDesc")}
              </p>
              {confirmAction.type === "boost" && boostError ? (
                <Alert variant="destructive" className="mt-3">
                  <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                    <span>{boostError.message}</span>
                    {boostError.showPricingLink ? (
                      <Link
                        href="/pricing"
                        className={buttonVariants({
                          size: "sm",
                          variant: "outline",
                        })}
                      >
                        {t("listings.boostUpgradeCta")}
                      </Link>
                    ) : null}
                  </AlertDescription>
                </Alert>
              ) : null}
            </CardContent>
            <CardFooter className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isConfirmBusy}
                onClick={closeConfirm}
              >
                {t("account.cancel")}
              </Button>
              <Button
                type="button"
                variant={confirmAction.type === "delete" ? "destructive" : "default"}
                disabled={isConfirmBusy}
                onClick={() => void handleConfirm()}
              >
                {isConfirmBusy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : null}
                {confirmAction.type === "sold"
                  ? t("listings.markSoldBtn")
                  : confirmAction.type === "boost"
                    ? t("listings.boostBtn")
                    : t("listings.deleteBtn")}
              </Button>
            </CardFooter>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
