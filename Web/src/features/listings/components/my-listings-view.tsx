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
  Search,
  Trash2,
} from "lucide-react";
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
import { useI18n } from "@/hooks/use-i18n";
import { resolveListingMediaUrl } from "@/features/listings/api/listings-api";
import {
  useDeleteListing,
  useMarkListingSold,
  useMyListings,
  useResubmitListing,
  useSellerQuota,
} from "@/features/listings/hooks/use-listings";
import type {
  ListingCondition,
  ListingStatus,
  SellerListingSummary,
} from "@/features/listings/types";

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
  const [statusFilter, setStatusFilter] = useState<ListingStatus | "ALL">(
    "ALL"
  );
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [confirmAction, setConfirmAction] = useState<{
    type: "sold" | "delete";
    item: SellerListingSummary;
  } | null>(null);

  const { data: quota } = useSellerQuota();
  const { data, isLoading, isError, refetch } = useMyListings({
    page,
    pageSize: 12,
    status: statusFilter === "ALL" ? undefined : statusFilter,
    search: search.trim() || undefined,
  });

  const markSoldMutation = useMarkListingSold();
  const resubmitMutation = useResubmitListing();
  const deleteMutation = useDeleteListing();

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
        <Alert variant={quota.remainingSlots <= 0 ? "destructive" : "default"}>
          <Info className="size-4" />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {t("listings.quotaBanner")
                .replace("{active}", String(quota.activeListingsCount))
                .replace("{max}", String(quota.maxActiveListings))}
            </span>
            {quota.remainingSlots <= 0 ? (
              <span className="font-medium">{t("listings.quotaReached")}</span>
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
              const statusProps = getStatusBadgeProps(item.status);
              const canEdit =
                item.status === "PendingReview" ||
                item.status === "NeedsRevision" ||
                item.status === "Approved";
              const canResubmit = item.status === "NeedsRevision";
              const canMarkSold = item.status === "Approved";
              const canDelete = item.status !== "SuspendedByReports";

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
                      <Badge variant="outline">
                        {t(getConditionLabelKey(item.condition))}
                      </Badge>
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

                    {item.status === "NeedsRevision" && item.moderationNote ? (
                      <Alert variant="destructive" className="py-2">
                        <AlertDescription className="text-xs">
                          <strong>{t("listings.revisionNoteLabel")}</strong>{" "}
                          {item.moderationNote}
                        </AlertDescription>
                      </Alert>
                    ) : null}

                    {item.expiresAt ? (
                      <p className="text-xs text-muted-foreground">
                        {t("listings.expiresOn")}{" "}
                        <span dir="ltr">
                          {new Date(item.expiresAt).toLocaleDateString()}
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

                    {canResubmit ? (
                      <Button
                        size="sm"
                        disabled={resubmitMutation.isPending}
                        onClick={() => resubmitMutation.mutate(item.id)}
                      >
                        <RefreshCw className="size-3.5" />
                        {t("listings.resubmitBtn")}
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

      {confirmAction ? (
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
                  : t("listings.confirmDeleteDesc")}
              </p>
            </CardContent>
            <CardFooter className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmAction(null)}
              >
                {t("account.cancel")}
              </Button>
              <Button
                type="button"
                variant={confirmAction.type === "delete" ? "destructive" : "default"}
                disabled={
                  markSoldMutation.isPending || deleteMutation.isPending
                }
                onClick={async () => {
                  if (confirmAction.type === "sold") {
                    await markSoldMutation.mutateAsync(confirmAction.item.id);
                  } else {
                    await deleteMutation.mutateAsync(confirmAction.item.id);
                  }
                  setConfirmAction(null);
                }}
              >
                {markSoldMutation.isPending || deleteMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : null}
                {confirmAction.type === "sold"
                  ? t("listings.markSoldBtn")
                  : t("listings.deleteBtn")}
              </Button>
            </CardFooter>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
