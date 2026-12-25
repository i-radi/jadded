import { ThumbnailImage } from "@/components/shared/thumbnail-image";
import type { ColumnDef } from "@tanstack/react-table";
import { BadgeCheck, Eye } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { TranslateFn, WebLang } from "@/lib/i18n";
import { resolveModerationMediaUrl } from "@/features/admin-moderation/api/admin-moderation-api";
import type {
  ModerationListingCondition,
  ModerationQueueItem,
} from "@/features/admin-moderation/types";
import { formatDate, formatDateTime, formatNumber } from "@/lib/i18n/format";

interface AdminModerationColumnActions {
  lang: WebLang;
  t: TranslateFn;
  onReview: (item: ModerationQueueItem) => void;
}

export function getConditionLabelKey(
  condition: ModerationListingCondition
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

export function getAdminModerationColumns(
  actions: AdminModerationColumnActions
): ColumnDef<ModerationQueueItem>[] {
  return [
    {
      accessorKey: "title",
      header: actions.t("adminModeration.colListing"),
      meta: {
        label: actions.t("adminModeration.colListing"),
        filterVariant: "text",
        filterPlaceholder: actions.t("adminModeration.searchPlaceholder"),
      },
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className="flex min-w-[220px] items-center gap-3 text-start">
            <div className="size-12 shrink-0 overflow-hidden rounded-md border border-border bg-muted">
              {item.coverPhotoUrl ? (
                <ThumbnailImage
                  thumbnailSrc={
                    item.coverThumbnailUrl
                      ? resolveModerationMediaUrl(item.coverThumbnailUrl)
                      : null
                  }
                  src={resolveModerationMediaUrl(item.coverPhotoUrl)}
                  alt={item.title}
                  className="size-full object-cover"
                />
              ) : null}
            </div>
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground">
                {item.title}
              </p>
              <p className="text-xs text-muted-foreground">
                {actions.lang === "ar"
                  ? item.categoryNameAr
                  : item.categoryNameEn}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: "sellerName",
      header: actions.t("adminModeration.colSeller"),
      meta: {
        label: actions.t("adminModeration.colSeller"),
        filterVariant: "text",
      },
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5 text-start">
          <span className="text-sm text-foreground">
            {row.original.sellerName}
          </span>
          {row.original.sellerIsVerifiedMerchant ? (
            <Badge variant="secondary" className="gap-1 px-1.5 py-0 text-[10px]">
              <BadgeCheck className="size-3 text-primary" />
              {actions.t("auth.verifiedMerchant")}
            </Badge>
          ) : null}
        </div>
      ),
    },
    {
      accessorKey: "priceEgp",
      header: actions.t("adminModeration.colPrice"),
      enableColumnFilter: false,
      cell: ({ row }) => (
        <span dir="ltr" className="font-mono text-xs font-semibold text-foreground">
          {formatNumber(row.original.priceEgp, actions.lang)} {actions.t("adminCategories.egp")}
        </span>
      ),
    },
    {
      accessorKey: "condition",
      header: actions.t("adminModeration.colCondition"),
      meta: {
        label: actions.t("adminModeration.colCondition"),
        filterVariant: "select",
        filterOptions: [
          { label: actions.t("listings.condNewSealed"), value: "NewSealed" },
          { label: actions.t("listings.condLikeNew"), value: "LikeNew" },
          { label: actions.t("listings.condUsedGood"), value: "UsedGood" },
          {
            label: actions.t("listings.condNeedsMaintenance"),
            value: "NeedsMaintenance",
          },
        ],
      },
      cell: ({ row }) => (
        <Badge
          variant={
            row.original.condition === "NeedsMaintenance"
              ? "destructive"
              : "outline"
          }
        >
          {actions.t(getConditionLabelKey(row.original.condition))}
        </Badge>
      ),
    },
    {
      accessorKey: "districtNameAr",
      header: actions.t("adminModeration.colLocation"),
      enableColumnFilter: false,
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {actions.lang === "ar"
            ? row.original.districtNameAr
            : row.original.districtNameEn}
        </span>
      ),
    },
    {
      accessorKey: "status",
      header: actions.t("adminModeration.colStatus"),
      meta: {
        label: actions.t("adminModeration.colStatus"),
        filterVariant: "select",
        filterOptions: [
          { label: actions.t("listings.statusPendingReview"), value: "PendingReview" },
          { label: actions.t("listings.statusNeedsRevision"), value: "NeedsRevision" },
        ],
      },
      cell: ({ row }) => (
        <Badge
          variant={
            row.original.status === "NeedsRevision" ? "outline" : "secondary"
          }
        >
          {row.original.status === "NeedsRevision"
            ? actions.t("listings.statusNeedsRevision")
            : actions.t("listings.statusPendingReview")}
        </Badge>
      ),
    },
    {
      accessorKey: "createdAt",
      header: actions.t("adminModeration.colCreatedAt"),
      enableColumnFilter: false,
      cell: ({ row }) => (
        <span dir="ltr" className="font-mono text-xs text-muted-foreground">
          {formatDate(row.original.createdAt, actions.lang)}
        </span>
      ),
    },
    {
      accessorKey: "reviewEnteredAt",
      header: actions.t("adminModeration.colWaitingSince"),
      enableColumnFilter: false,
      cell: ({ row }) => (
        <span dir="ltr" className="font-mono text-xs text-muted-foreground">
          {row.original.reviewEnteredAt
            ? formatDateTime(row.original.reviewEnteredAt, actions.lang)
            : "—"}
        </span>
      ),
    },
    {
      id: "actions",
      header: actions.t("adminModeration.colActions"),
      enableSorting: false,
      cell: ({ row }) => (
        <Button
          size="sm"
          variant="outline"
          onClick={() => actions.onReview(row.original)}
        >
          <Eye className="size-3.5" />
          {actions.t("adminModeration.reviewBtn")}
        </Button>
      ),
    },
  ];
}
