"use client";

import { useMemo, useState } from "react";
import { DataTable, useUrlDataTableState } from "@/components/shared/data-table";
import {
  useAdminReportsPaged,
  useDismissReports,
  useTakedownReportedListing,
  useUpholdReports,
} from "@/features/admin-reports/hooks/use-admin-reports";
import { getAdminReportColumns } from "@/features/admin-reports/components/admin-report-columns";
import { UpholdReportsModal } from "@/features/admin-reports/components/uphold-reports-modal";
import type { AdminReportSummary } from "@/features/admin-reports/types";
import { TakedownDialog } from "@/components/shared/takedown-dialog";
import { useI18n } from "@/hooks/use-i18n";
import { ExportCsvButton } from "@/components/shared/export-csv-button";
import { serializeTableQueryParams } from "@/lib/table/table-contract";

export function AdminReportsTable() {
  const { queryState, setQueryState } = useUrlDataTableState({
    pageSize: 20,
    sortBy: "createdAt",
    sortDir: "desc",
  });
  const { data, isLoading, isFetching, isError, refetch } =
    useAdminReportsPaged(queryState);
  const upholdMutation = useUpholdReports();
  const dismissMutation = useDismissReports();
  const takedownMutation = useTakedownReportedListing();
  const { lang, t } = useI18n();
  const [takedownTarget, setTakedownTarget] =
    useState<AdminReportSummary | null>(null);

  const [upholdTarget, setUpholdTarget] = useState<AdminReportSummary | null>(
    null
  );

  const isBusy = upholdMutation.isPending || dismissMutation.isPending;

  const columns = useMemo(
    () =>
      getAdminReportColumns({
        t,
        lang,
        isBusy,
        onUphold: (report) => setUpholdTarget(report),
        onTakedown: (report) => setTakedownTarget(report),
        onDismiss: (report) => {
          dismissMutation.mutate({ listingId: report.listingId });
        },
      }),
    [dismissMutation, isBusy, t, lang]
  );

  return (
    <>
      <DataTable<AdminReportSummary, unknown>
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
        globalSearchPlaceholder={t("adminReports.searchPlaceholder")}
        getRowId={(row) => row.id}
        toolbarActions={
          <ExportCsvButton
            path="/admin/reports/export"
            name="reports"
            query={serializeTableQueryParams(queryState)}
          />
        }
      />

      {takedownTarget ? (
        <TakedownDialog
          listingTitle={takedownTarget.listingTitle}
          isPending={takedownMutation.isPending}
          onClose={() => setTakedownTarget(null)}
          onConfirm={(reason) =>
            takedownMutation.mutateAsync({
              listingId: takedownTarget.listingId,
              reason,
            })
          }
        />
      ) : null}

      {upholdTarget ? (
        <UpholdReportsModal
          report={upholdTarget}
          isPending={upholdMutation.isPending}
          onClose={() => setUpholdTarget(null)}
          onConfirm={async ({ note, banSeller, reclassifyMerchant }) => {
            await upholdMutation.mutateAsync({
              listingId: upholdTarget.listingId,
              sellerId: upholdTarget.sellerId,
              note,
              banSeller,
              reclassifyMerchant,
            });
          }}
        />
      ) : null}
    </>
  );
}
