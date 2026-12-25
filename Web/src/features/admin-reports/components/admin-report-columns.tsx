import type { ColumnDef } from "@tanstack/react-table";
import { CheckCircle2, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { TranslateFn } from "@/lib/i18n";
import type {
  AdminReportSummary,
  ReportReasonType,
  ReportStatusType,
} from "@/features/admin-reports/types";
import { formatDate } from "@/lib/i18n/format";
import type { WebLang } from "@/lib/i18n";

interface AdminReportColumnActions {
  t: TranslateFn;
  lang: WebLang;
  onUphold: (report: AdminReportSummary) => void;
  onDismiss: (report: AdminReportSummary) => void;
  onTakedown: (report: AdminReportSummary) => void;
  isBusy?: boolean;
}

function getReasonLabelKey(
  reason: ReportReasonType
):
  | "listings.report.reasonFakePrice"
  | "listings.report.reasonMisleadingCondition"
  | "listings.report.reasonDisguisedMerchant"
  | "listings.report.reasonAlreadySold"
  | "listings.report.reasonScam"
  | "listings.report.reasonInappropriate" {
  switch (reason) {
    case "FakePrice":
      return "listings.report.reasonFakePrice";
    case "MisleadingCondition":
      return "listings.report.reasonMisleadingCondition";
    case "DisguisedMerchant":
      return "listings.report.reasonDisguisedMerchant";
    case "AlreadySold":
      return "listings.report.reasonAlreadySold";
    case "Scam":
      return "listings.report.reasonScam";
    case "Inappropriate":
    default:
      return "listings.report.reasonInappropriate";
  }
}

function getReportStatusBadge(
  status: ReportStatusType,
  t: TranslateFn
): { variant: "default" | "secondary" | "destructive" | "outline"; label: string } {
  switch (status) {
    case "Open":
      return { variant: "destructive", label: t("adminReports.statusOpen") };
    case "Upheld":
      return { variant: "default", label: t("adminReports.statusUpheld") };
    case "Dismissed":
    default:
      return { variant: "secondary", label: t("adminReports.statusDismissed") };
  }
}

export function getAdminReportColumns(
  actions: AdminReportColumnActions
): ColumnDef<AdminReportSummary>[] {
  return [
    {
      accessorKey: "listingTitle",
      header: actions.t("adminReports.colListing"),
      meta: {
        label: actions.t("adminReports.colListing"),
        filterVariant: "text",
        filterPlaceholder: actions.t("adminReports.searchPlaceholder"),
      },
      cell: ({ row }) => (
        <div className="min-w-[180px] space-y-1 text-start">
          <p className="font-medium text-foreground">
            {row.original.listingTitle}
          </p>
          <Badge variant="outline" className="text-[10px]">
            {row.original.listingStatus}
          </Badge>
        </div>
      ),
    },
    {
      accessorKey: "sellerName",
      header: actions.t("adminReports.colSeller"),
      meta: {
        label: actions.t("adminReports.colSeller"),
        filterVariant: "text",
      },
      cell: ({ row }) => (
        <span className="text-sm text-foreground">
          {row.original.sellerName}
        </span>
      ),
    },
    {
      accessorKey: "reporterName",
      header: actions.t("adminReports.colReporter"),
      enableColumnFilter: false,
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {row.original.reporterName}
        </span>
      ),
    },
    {
      accessorKey: "reason",
      header: actions.t("adminReports.colReason"),
      meta: {
        label: actions.t("adminReports.colReason"),
        filterVariant: "select",
        filterOptions: [
          { label: actions.t("listings.report.reasonFakePrice"), value: "FakePrice" },
          {
            label: actions.t("listings.report.reasonMisleadingCondition"),
            value: "MisleadingCondition",
          },
          {
            label: actions.t("listings.report.reasonDisguisedMerchant"),
            value: "DisguisedMerchant",
          },
          { label: actions.t("listings.report.reasonAlreadySold"), value: "AlreadySold" },
          { label: actions.t("listings.report.reasonScam"), value: "Scam" },
          {
            label: actions.t("listings.report.reasonInappropriate"),
            value: "Inappropriate",
          },
        ],
      },
      cell: ({ row }) => (
        <Badge variant="secondary">
          {actions.t(getReasonLabelKey(row.original.reason))}
        </Badge>
      ),
    },
    {
      accessorKey: "details",
      header: actions.t("adminReports.colDetails"),
      enableColumnFilter: false,
      cell: ({ row }) => (
        <p className="max-w-[200px] truncate text-xs text-muted-foreground">
          {row.original.details || "—"}
        </p>
      ),
    },
    {
      accessorKey: "openReportsCount",
      header: actions.t("adminReports.colOpenCount"),
      enableColumnFilter: false,
      cell: ({ row }) => (
        <Badge variant="outline" className="font-mono">
          {row.original.openReportsCount}
        </Badge>
      ),
    },
    {
      accessorKey: "status",
      header: actions.t("adminReports.colStatus"),
      meta: {
        label: actions.t("adminReports.colStatus"),
        filterVariant: "select",
        filterOptions: [
          { label: actions.t("adminReports.statusOpen"), value: "Open" },
          { label: actions.t("adminReports.statusUpheld"), value: "Upheld" },
          {
            label: actions.t("adminReports.statusDismissed"),
            value: "Dismissed",
          },
        ],
      },
      cell: ({ row }) => {
        const badge = getReportStatusBadge(row.original.status, actions.t);
        return <Badge variant={badge.variant}>{badge.label}</Badge>;
      },
    },
    {
      accessorKey: "createdAt",
      header: actions.t("adminReports.colCreatedAt"),
      enableColumnFilter: false,
      cell: ({ row }) => (
        <span dir="ltr" className="font-mono text-xs text-muted-foreground">
          {formatDate(row.original.createdAt, actions.lang)}
        </span>
      ),
    },
    {
      id: "actions",
      header: actions.t("adminReports.colActions"),
      enableSorting: false,
      cell: ({ row }) => {
        const report = row.original;
        const takedown =
          report.listingStatus === "SuspendedByReports" ? (
            <Button
              size="sm"
              variant="destructive"
              disabled={actions.isBusy}
              onClick={() => actions.onTakedown(report)}
            >
              {actions.t("takedown.action")}
            </Button>
          ) : null;
        if (report.status !== "Open") {
          return takedown ?? <span className="text-xs text-muted-foreground">—</span>;
        }

        return (
          <div className="flex min-w-56 flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="destructive"
              disabled={actions.isBusy}
              onClick={() => actions.onUphold(report)}
            >
              <ShieldAlert className="size-3.5" />
              {actions.t("adminReports.upholdBtn")}
            </Button>

            <Button
              size="sm"
              variant="outline"
              disabled={actions.isBusy}
              onClick={() => actions.onDismiss(report)}
            >
              <CheckCircle2 className="size-3.5" />
              {actions.t("adminReports.dismissBtn")}
            </Button>

            {takedown}
          </div>
        );
      },
    },
  ];
}
