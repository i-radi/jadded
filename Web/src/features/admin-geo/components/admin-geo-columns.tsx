import type { ColumnDef } from "@tanstack/react-table";
import { MapPin, Power, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { TranslateFn } from "@/lib/i18n";
import type { AdminGovernorate } from "@/features/admin-geo/types";

interface AdminGeoColumnActions {
  t: TranslateFn;
  onToggleGovernorate: (gov: AdminGovernorate, nextActive: boolean) => void;
  onOpenDistricts: (gov: AdminGovernorate) => void;
  isBusy?: boolean;
}

export function getAdminGeoColumns(
  actions: AdminGeoColumnActions
): ColumnDef<AdminGovernorate>[] {
  return [
    {
      accessorKey: "nameAr",
      header: actions.t("adminGeo.colName"),
      meta: {
        label: actions.t("adminGeo.colName"),
        filterVariant: "text",
        filterPlaceholder: actions.t("adminGeo.searchPlaceholder"),
      },
      cell: ({ row }) => (
        <div className="min-w-[160px] text-start">
          <p className="font-medium text-foreground">{row.original.nameAr}</p>
          <p className="text-xs text-muted-foreground" dir="ltr">
            {row.original.nameEn}
          </p>
        </div>
      ),
    },
    {
      accessorKey: "slug",
      header: actions.t("adminGeo.colSlug"),
      meta: {
        label: actions.t("adminGeo.colSlug"),
        filterVariant: "text",
      },
      cell: ({ row }) => (
        <span dir="ltr" className="font-mono text-xs text-muted-foreground">
          {row.original.slug}
        </span>
      ),
    },
    {
      accessorKey: "isActive",
      header: actions.t("adminGeo.colStatus"),
      meta: {
        label: actions.t("adminGeo.colStatus"),
        filterVariant: "boolean",
      },
      cell: ({ row }) =>
        row.original.isActive ? (
          <Badge>{actions.t("adminGeo.statusActive")}</Badge>
        ) : (
          <Badge variant="secondary">
            {actions.t("adminGeo.statusComingSoon")}
          </Badge>
        ),
    },
    {
      accessorKey: "activeDistrictCount",
      header: actions.t("adminGeo.colDistricts"),
      enableColumnFilter: false,
      cell: ({ row }) => (
        <span dir="ltr" className="font-mono text-xs text-foreground">
          {row.original.activeDistrictCount} / {row.original.districtCount}
        </span>
      ),
    },
    {
      accessorKey: "waitlistCount",
      header: actions.t("adminGeo.colWaitlist"),
      enableColumnFilter: false,
      cell: ({ row }) => (
        <Badge variant="outline" className="gap-1 font-mono">
          <Users className="size-3 text-muted-foreground" />
          <span>{row.original.waitlistCount}</span>
        </Badge>
      ),
    },
    {
      id: "actions",
      header: actions.t("adminGeo.colActions"),
      enableSorting: false,
      cell: ({ row }) => {
        const gov = row.original;
        return (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={gov.isActive ? "outline" : "default"}
              disabled={actions.isBusy}
              onClick={() => actions.onToggleGovernorate(gov, !gov.isActive)}
            >
              <Power className="size-3.5" />
              {gov.isActive
                ? actions.t("adminGeo.deactivate")
                : actions.t("adminGeo.activate")}
            </Button>

            <Button
              size="sm"
              variant="secondary"
              onClick={() => actions.onOpenDistricts(gov)}
            >
              <MapPin className="size-3.5" />
              {actions.t("adminGeo.districtsBtn")} ({gov.districtCount})
            </Button>
          </div>
        );
      },
    },
  ];
}
