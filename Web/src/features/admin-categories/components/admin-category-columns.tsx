import type { ColumnDef } from "@tanstack/react-table";
import { Pencil, Power } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { TranslateFn, WebLang } from "@/lib/i18n";
import type { AdminCategory } from "@/features/admin-categories/types";

interface AdminCategoryColumnActions {
  lang: WebLang;
  t: TranslateFn;
  onEdit: (category: AdminCategory) => void;
  onToggleStatus: (category: AdminCategory, nextActive: boolean) => void;
  isBusy?: boolean;
}

export function getAdminCategoryColumns(
  actions: AdminCategoryColumnActions
): ColumnDef<AdminCategory>[] {
  return [
    {
      accessorKey: "nameAr",
      header: actions.t("adminCategories.colName"),
      meta: {
        label: actions.t("adminCategories.colName"),
        filterVariant: "text",
        filterPlaceholder: actions.t("adminCategories.searchPlaceholder"),
      },
      cell: ({ row }) => {
        const cat = row.original;
        const parentName =
          actions.lang === "ar" ? cat.parentNameAr : cat.parentNameEn;
        return (
          <div className="min-w-[180px] text-start">
            <p className="font-medium text-foreground">{cat.nameAr}</p>
            <p className="text-xs text-muted-foreground" dir="ltr">
              {cat.nameEn} ({cat.slug})
            </p>
            {parentName ? (
              <p className="text-xs text-muted-foreground">↳ {parentName}</p>
            ) : null}
          </div>
        );
      },
    },
    {
      accessorKey: "isParent",
      header: actions.t("adminCategories.colType"),
      meta: {
        label: actions.t("adminCategories.colType"),
        filterVariant: "boolean",
      },
      cell: ({ row }) => (
        <Badge variant={row.original.isParent ? "default" : "secondary"}>
          {row.original.isParent
            ? actions.t("adminCategories.typeParent")
            : actions.t("adminCategories.typeSubcategory")}
        </Badge>
      ),
    },
    {
      accessorKey: "minAllowedPriceEgp",
      header: actions.t("adminCategories.colMinPrice"),
      enableColumnFilter: false,
      cell: ({ row }) => (
        <span dir="ltr" className="font-mono text-xs text-foreground">
          {row.original.minAllowedPriceEgp} {actions.t("adminCategories.egp")}
        </span>
      ),
    },
    {
      accessorKey: "autoApproveMaxPriceEgp",
      header: actions.t("adminCategories.colAutoApprove"),
      enableColumnFilter: false,
      cell: ({ row }) => {
        const cap = row.original.autoApproveMaxPriceEgp;
        if (cap === 0) {
          return (
            <Badge variant="outline">
              {actions.t("adminCategories.disabled")}
            </Badge>
          );
        }
        return (
          <span dir="ltr" className="font-mono text-xs text-foreground">
            {cap} {actions.t("adminCategories.egp")}
          </span>
        );
      },
    },
    {
      accessorKey: "forceAdminReview",
      header: actions.t("adminCategories.colForceReview"),
      meta: {
        label: actions.t("adminCategories.colForceReview"),
        filterVariant: "boolean",
      },
      cell: ({ row }) => (
        <Badge
          variant={row.original.forceAdminReview ? "destructive" : "secondary"}
        >
          {row.original.forceAdminReview
            ? actions.t("adminCategories.yes")
            : actions.t("adminCategories.no")}
        </Badge>
      ),
    },
    {
      accessorKey: "isActive",
      header: actions.t("adminCategories.colStatus"),
      meta: {
        label: actions.t("adminCategories.colStatus"),
        filterVariant: "boolean",
      },
      cell: ({ row }) => (
        <Badge variant={row.original.isActive ? "default" : "secondary"}>
          {row.original.isActive
            ? actions.t("adminCategories.active")
            : actions.t("adminCategories.inactive")}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: actions.t("adminCategories.colActions"),
      enableSorting: false,
      cell: ({ row }) => {
        const cat = row.original;
        return (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={actions.isBusy}
              onClick={() => actions.onEdit(cat)}
            >
              <Pencil className="size-3.5" />
              {actions.t("adminCategories.editBtn")}
            </Button>

            <Button
              size="sm"
              variant={cat.isActive ? "outline" : "default"}
              disabled={actions.isBusy}
              onClick={() => actions.onToggleStatus(cat, !cat.isActive)}
            >
              <Power className="size-3.5" />
              {cat.isActive
                ? actions.t("adminCategories.deactivateBtn")
                : actions.t("adminCategories.activateBtn")}
            </Button>
          </div>
        );
      },
    },
  ];
}
