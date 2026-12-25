"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { parseAsStringEnum, useQueryState } from "nuqs";
import { DataTable, useUrlDataTableState } from "@/components/shared/data-table";
import { ExportCsvButton } from "@/components/shared/export-csv-button";
import { TakedownDialog } from "@/components/shared/takedown-dialog";
import { buttonVariants } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { useI18n } from "@/hooks/use-i18n";
import { serializeTableQueryParams } from "@/lib/table/table-contract";
import { AdminListingDetailDrawer } from "@/features/admin-moderation/components/admin-listing-detail-drawer";
import {
  getAdminListingColumns,
  LISTING_STATUS_LABELS,
} from "@/features/admin-moderation/components/admin-listing-columns";
import {
  useAdminListingsPaged,
  useTakedownListing,
} from "@/features/admin-moderation/hooks/use-admin-moderation";
import {
  ADMIN_LISTING_STATUSES,
  type AdminListing,
  type AdminListingStatus,
} from "@/features/admin-moderation/types";

export function AdminListingsTable() {
  // No default sort: the API then puts live listings first.
  const { queryState, setQueryState } = useUrlDataTableState({ pageSize: 20 });
  const [status, setStatus] = useQueryState(
    "status",
    parseAsStringEnum<AdminListingStatus>([...ADMIN_LISTING_STATUSES])
  );
  const { data, isLoading, isFetching, isError, refetch } =
    useAdminListingsPaged(queryState, status);
  const takedownMutation = useTakedownListing();
  const { lang, t } = useI18n();
  const [target, setTarget] = useState<AdminListing | null>(null);
  const [viewId, setViewId] = useState<string | null>(null);

  const columns = useMemo(
    () =>
      getAdminListingColumns({
        t,
        lang,
        onTakedown: setTarget,
        onView: (listing) => setViewId(listing.id),
        showingDeleted: status === "Deleted",
      }),
    [lang, status, t]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="text-start">
          <h1 className="text-2xl font-bold tracking-tight">
            {t("adminListings.pageTitle")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("adminListings.pageSubtitle")}
          </p>
        </div>
        <Link
          href="/admin"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <ArrowRight className="size-4 rtl:rotate-180" />
          <span>{t("adminModeration.backToAdmin")}</span>
        </Link>
      </div>

      <DataTable<AdminListing, unknown>
        mode="server"
        columns={columns}
        data={data?.items ?? []}
        totalCount={data?.totalCount ?? 0}
        queryState={queryState}
        onQueryChange={setQueryState}
        isLoading={isLoading}
        isFetching={isFetching}
        isError={isError}
        onRetry={() => refetch()}
        pageSizeOptions={[10, 20, 50]}
        defaultPageSize={20}
        globalSearchPlaceholder={t("adminListings.searchPlaceholder")}
        getRowId={(row) => row.id}
        extraActiveFilterCount={status ? 1 : 0}
        onResetExtraFilters={() => void setStatus(null)}
        toolbarActions={
          <>
          <div className="w-44">
            <Select
              aria-label={t("adminModeration.colStatus")}
              value={status ?? ""}
              onChange={(event) => {
                void setStatus(
                  (event.target.value || null) as AdminListingStatus | null
                );
                setQueryState({ ...queryState, page: 1 });
              }}
            >
              <option value="">{t("listings.statusAll")}</option>
              {ADMIN_LISTING_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {t(LISTING_STATUS_LABELS[value])}
                </option>
              ))}
            </Select>
          </div>
          <ExportCsvButton
            path="/admin/listings/export"
            name="listings"
            query={{
              ...serializeTableQueryParams(queryState),
              status: status ?? undefined,
            }}
          />
          </>
        }
      />

      {viewId ? (
        <AdminListingDetailDrawer id={viewId} onClose={() => setViewId(null)} />
      ) : null}

      {target ? (
        <TakedownDialog
          listingTitle={target.title}
          isPending={takedownMutation.isPending}
          onClose={() => setTarget(null)}
          onConfirm={(reason) =>
            takedownMutation.mutateAsync({ id: target.id, reason })
          }
        />
      ) : null}
    </div>
  );
}
