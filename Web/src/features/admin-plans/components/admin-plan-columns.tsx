import type { ColumnDef } from "@tanstack/react-table";
import { Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { TranslateFn, WebLang } from "@/lib/i18n";
import type { AdminPlan } from "@/features/admin-plans/types";
import { formatNumber } from "@/lib/i18n/format";

interface AdminPlanColumnActions {
  t: TranslateFn;
  lang: WebLang;
  onEdit: (plan: AdminPlan) => void;
}

export function getAdminPlanColumns(
  actions: AdminPlanColumnActions
): ColumnDef<AdminPlan>[] {
  const { t, lang } = actions;

  return [
    {
      accessorKey: "code",
      header: t("adminPlans.colPlan"),
      meta: { label: t("adminPlans.colPlan") },
      cell: ({ row }) => (
        <div className="min-w-[140px] space-y-0.5 text-start">
          <p className="font-medium text-foreground">
            {lang === "ar" ? row.original.nameAr : row.original.nameEn}
          </p>
          <p dir="ltr" className="text-start font-mono text-xs text-muted-foreground">
            {row.original.code}
          </p>
        </div>
      ),
    },
    {
      accessorKey: "maxActiveListings",
      header: t("adminPlans.colMaxListings"),
      meta: { label: t("adminPlans.colMaxListings") },
      cell: ({ row }) =>
        row.original.maxActiveListings === null ? (
          <Badge variant="secondary">{t("common.unlimited")}</Badge>
        ) : (
          <span dir="ltr" className="font-mono text-sm">
            {row.original.maxActiveListings}
          </span>
        ),
    },
    {
      accessorKey: "listingDurationDays",
      header: t("adminPlans.colDuration"),
      meta: { label: t("adminPlans.colDuration") },
      cell: ({ row }) => (
        <span className="text-sm">
          <span dir="ltr" className="font-mono">
            {row.original.listingDurationDays}
          </span>{" "}
          {t("common.days")}
        </span>
      ),
    },
    {
      accessorKey: "monthlyPriceEgp",
      header: t("adminPlans.colPrice"),
      meta: { label: t("adminPlans.colPrice") },
      cell: ({ row }) => (
        <span dir="ltr" className="font-mono text-sm font-semibold">
          {formatNumber(row.original.monthlyPriceEgp, lang)}{" "}
          {t("adminCategories.egp")}
        </span>
      ),
    },
    {
      accessorKey: "priorityWeight",
      header: t("adminPlans.colPriority"),
      meta: { label: t("adminPlans.colPriority") },
      cell: ({ row }) => (
        <span dir="ltr" className="font-mono text-sm">
          {row.original.priorityWeight}
        </span>
      ),
    },
    {
      accessorKey: "featuredBoostsPerMonth",
      header: t("adminPlans.colBoosts"),
      meta: { label: t("adminPlans.colBoosts") },
      cell: ({ row }) => (
        <span dir="ltr" className="font-mono text-sm">
          {row.original.featuredBoostsPerMonth}
        </span>
      ),
    },
    {
      accessorKey: "isActive",
      header: t("adminPlans.colActive"),
      meta: { label: t("adminPlans.colActive") },
      cell: ({ row }) => (
        <Badge variant={row.original.isActive ? "default" : "outline"}>
          {row.original.isActive
            ? t("adminPlans.active")
            : t("adminPlans.inactive")}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: t("adminReports.colActions"),
      enableSorting: false,
      cell: ({ row }) => (
        <Button
          size="sm"
          variant="outline"
          onClick={() => actions.onEdit(row.original)}
        >
          <Pencil className="size-3.5" />
          {t("adminPlans.editBtn")}
        </Button>
      ),
    },
  ];
}
