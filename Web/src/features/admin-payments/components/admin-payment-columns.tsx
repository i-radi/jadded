import type { ColumnDef } from "@tanstack/react-table";
import { CheckCircle2, ImageIcon, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { TranslateFn, WebLang } from "@/lib/i18n";
import { isSafeMediaUrl, resolveApiMediaUrl } from "@/lib/utils/media-url";
import type {
  AdminManualProof,
  ManualProofStatus,
} from "@/features/admin-payments/types";
import { formatDateTime, formatNumber } from "@/lib/i18n/format";

interface AdminPaymentColumnActions {
  t: TranslateFn;
  lang: WebLang;
  onApprove: (proof: AdminManualProof) => void;
  onReject: (proof: AdminManualProof) => void;
  onPreview: (proof: AdminManualProof) => void;
  isBusy?: boolean;
}

export function getProofStatusBadge(
  status: ManualProofStatus,
  t: TranslateFn
): {
  variant: "default" | "secondary" | "destructive" | "outline";
  label: string;
} {
  switch (status) {
    case "Approved":
      return { variant: "default", label: t("adminPayments.statusApproved") };
    case "Rejected":
      return {
        variant: "destructive",
        label: t("adminPayments.statusRejected"),
      };
    case "Pending":
    default:
      return { variant: "secondary", label: t("adminPayments.statusPending") };
  }
}

export function getAdminPaymentColumns(
  actions: AdminPaymentColumnActions
): ColumnDef<AdminManualProof>[] {
  const { t, lang } = actions;

  return [
    {
      accessorKey: "userName",
      header: t("adminPayments.colUser"),
      enableSorting: false,
      enableColumnFilter: false,
      meta: { label: t("adminPayments.colUser") },
      cell: ({ row }) => (
        <div className="min-w-[180px] space-y-0.5 text-start">
          <p className="font-medium text-foreground">{row.original.userName}</p>
          <p dir="ltr" className="text-start text-xs text-muted-foreground">
            {row.original.userEmail}
          </p>
          {row.original.userPhone ? (
            <p dir="ltr" className="text-start text-xs text-muted-foreground">
              {row.original.userPhone}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      accessorKey: "planCode",
      header: t("adminPayments.colPlan"),
      enableSorting: false,
      enableColumnFilter: false,
      meta: { label: t("adminPayments.colPlan") },
      cell: ({ row }) => (
        <span className="text-sm">
          {lang === "ar" ? row.original.planNameAr : row.original.planNameEn}
        </span>
      ),
    },
    {
      accessorKey: "method",
      header: t("adminPayments.colMethod"),
      enableSorting: false,
      enableColumnFilter: false,
      meta: { label: t("adminPayments.colMethod") },
      cell: ({ row }) => (
        <Badge variant="outline">
          {row.original.method === "InstaPay"
            ? t("payment.methodInstaPay")
            : t("payment.methodVodafoneCash")}
        </Badge>
      ),
    },
    {
      accessorKey: "amountEgp",
      header: t("adminPayments.colAmount"),
      enableSorting: false,
      enableColumnFilter: false,
      meta: { label: t("adminPayments.colAmount") },
      cell: ({ row }) => (
        <span dir="ltr" className="font-mono text-sm font-semibold">
          {formatNumber(row.original.amountEgp, lang)}{" "}
          {t("adminCategories.egp")}
        </span>
      ),
    },
    {
      accessorKey: "referenceNumber",
      header: t("adminPayments.colReference"),
      enableSorting: false,
      enableColumnFilter: false,
      meta: { label: t("adminPayments.colReference") },
      cell: ({ row }) => (
        <span dir="ltr" className="font-mono text-xs">
          {row.original.referenceNumber}
        </span>
      ),
    },
    {
      id: "screenshot",
      header: t("adminPayments.colScreenshot"),
      enableSorting: false,
      enableColumnFilter: false,
      meta: { label: t("adminPayments.colScreenshot") },
      cell: ({ row }) => {
        const url = row.original.screenshotUrl;
        if (!isSafeMediaUrl(url)) {
          return (
            <span className="text-xs text-muted-foreground">
              {t("adminPayments.noScreenshot")}
            </span>
          );
        }
        return (
          <button
            type="button"
            onClick={() => actions.onPreview(row.original)}
            aria-label={t("adminPayments.viewScreenshot")}
            className="group relative block size-14 overflow-hidden rounded-md border border-border bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- Dynamic proxy/R2 proof image */}
            <img
              src={resolveApiMediaUrl(url)}
              alt=""
              loading="lazy"
              className="size-full object-cover"
            />
            <span className="absolute inset-0 flex items-center justify-center bg-background/60 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              <ImageIcon className="size-4 text-foreground" />
            </span>
          </button>
        );
      },
    },
    {
      accessorKey: "status",
      header: t("adminPayments.colStatus"),
      enableSorting: false,
      meta: {
        label: t("adminPayments.colStatus"),
        filterVariant: "select",
        filterOptions: [
          { label: t("adminPayments.statusPending"), value: "Pending" },
          { label: t("adminPayments.statusApproved"), value: "Approved" },
          { label: t("adminPayments.statusRejected"), value: "Rejected" },
        ],
      },
      cell: ({ row }) => {
        const badge = getProofStatusBadge(row.original.status, t);
        return (
          <div className="space-y-1 text-start">
            <Badge variant={badge.variant}>{badge.label}</Badge>
            {row.original.adminNote ? (
              <p
                dir="auto"
                className="max-w-[200px] text-xs text-muted-foreground"
                title={row.original.adminNote}
              >
                <span className="font-medium">
                  {t("adminPayments.colNote")}:
                </span>{" "}
                {row.original.adminNote}
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      accessorKey: "createdAt",
      header: t("adminPayments.colCreatedAt"),
      enableSorting: false,
      enableColumnFilter: false,
      meta: { label: t("adminPayments.colCreatedAt") },
      cell: ({ row }) => (
        <span dir="ltr" className="font-mono text-xs text-muted-foreground">
          {formatDateTime(row.original.createdAt, lang)}
        </span>
      ),
    },
    {
      id: "actions",
      header: t("adminReports.colActions"),
      enableSorting: false,
      enableColumnFilter: false,
      cell: ({ row }) => {
        const proof = row.original;
        if (proof.status !== "Pending") {
          return <span className="text-xs text-muted-foreground">—</span>;
        }

        return (
          <div className="flex min-w-56 flex-wrap items-center gap-2">
            <Button
              size="sm"
              disabled={actions.isBusy}
              onClick={() => actions.onApprove(proof)}
            >
              <CheckCircle2 className="size-3.5" />
              {t("adminPayments.approveBtn")}
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={actions.isBusy}
              onClick={() => actions.onReject(proof)}
            >
              <XCircle className="size-3.5" />
              {t("adminPayments.rejectBtn")}
            </Button>
          </div>
        );
      },
    },
  ];
}
