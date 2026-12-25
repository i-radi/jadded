import type { ColumnDef } from "@tanstack/react-table";
import Link from "next/link";
import { Eye } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { TranslateFn, WebLang, WebTranslationKey } from "@/lib/i18n";
import type {
  AdminListing,
  ModerationListingStatus,
} from "@/features/admin-moderation/types";
import { formatDate, formatNumber } from "@/lib/i18n/format";

export const LISTING_STATUS_LABELS: Record<
  ModerationListingStatus | "Deleted",
  WebTranslationKey
> = {
  Deleted: "adminListings.statusDeleted",
  Draft: "listings.statusDraft",
  PendingReview: "listings.statusPendingReview",
  NeedsRevision: "listings.statusNeedsRevision",
  Approved: "listings.statusApproved",
  Rejected: "listings.statusRejected",
  Sold: "listings.statusSold",
  Expired: "listings.statusExpired",
  SuspendedByReports: "listings.statusSuspended",
};

export function getAdminListingColumns(actions: {
  t: TranslateFn;
  lang: WebLang;
  onTakedown: (listing: AdminListing) => void;
  onView: (listing: AdminListing) => void;
  /** Deleted rows keep their old status, but there is nothing left to take down. */
  showingDeleted?: boolean;
}): ColumnDef<AdminListing>[] {
  const { t, lang } = actions;
  return [
    {
      accessorKey: "title",
      header: t("adminModeration.colListing"),
      meta: { label: t("adminModeration.colListing"), filterVariant: "text" },
      cell: ({ row }) => (
        <div className="min-w-[200px] text-start">
          {row.original.status === "Approved" ? (
            <Link
              href={`/listings/${row.original.id}`}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              {row.original.title}
            </Link>
          ) : (
            <p className="font-medium text-foreground">{row.original.title}</p>
          )}
          <p dir="ltr" className="font-mono text-[10px] text-muted-foreground">
            {row.original.id}
          </p>
        </div>
      ),
    },
    {
      accessorKey: "sellerName",
      header: t("adminModeration.colSeller"),
      enableSorting: false,
      cell: ({ row }) => (
        <div className="text-start">
          <p className="text-sm text-foreground">{row.original.sellerName}</p>
          <p className="text-xs text-muted-foreground">
            {row.original.sellerEmail}
          </p>
        </div>
      ),
    },
    {
      accessorKey: "priceEgp",
      header: t("adminModeration.colPrice"),
      meta: { label: t("adminModeration.colPrice"), filterVariant: "numberRange" },
      cell: ({ row }) => (
        <span dir="ltr" className="font-mono text-xs font-semibold">
          {formatNumber(row.original.priceEgp, lang)} {t("adminCategories.egp")}
        </span>
      ),
    },
    {
      accessorKey: "status",
      header: t("adminModeration.colStatus"),
      // Not sortable on the API; filtered by the select in the toolbar.
      enableSorting: false,
      meta: { label: t("adminModeration.colStatus") },
      cell: ({ row }) => (
        <Badge
          variant={
            row.original.status === "SuspendedByReports"
              ? "warning"
              : "secondary"
          }
        >
          {t(
            LISTING_STATUS_LABELS[row.original.status] ?? "listings.statusApproved"
          )}
        </Badge>
      ),
    },
    {
      accessorKey: "openReportsCount",
      header: t("adminReports.colOpenCount"),
      enableSorting: false,
      cell: ({ row }) => (
        <Badge variant="outline" className="font-mono">
          {row.original.openReportsCount}
        </Badge>
      ),
    },
    {
      accessorKey: "createdAt",
      header: t("adminListings.colCreatedAt"),
      cell: ({ row }) => (
        <span dir="ltr" className="font-mono text-xs text-muted-foreground">
          {formatDate(row.original.createdAt, lang)}
        </span>
      ),
    },
    {
      id: "actions",
      header: t("adminModeration.colActions"),
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex min-w-56 flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="min-h-11 sm:min-h-9"
            onClick={() => actions.onView(row.original)}
          >
            <Eye className="size-4" />
            {t("adminListings.view")}
          </Button>
          {!actions.showingDeleted &&
          (row.original.status === "Approved" ||
            row.original.status === "SuspendedByReports") ? (
            <Button
              size="sm"
              variant="destructive"
              className="min-h-11 sm:min-h-9"
              onClick={() => actions.onTakedown(row.original)}
            >
              {t("takedown.action")}
            </Button>
          ) : null}
        </div>
      ),
    },
  ];
}
