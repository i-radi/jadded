"use client";

import { useMemo, useState } from "react";
import { DataTable, useUrlDataTableState } from "@/components/shared/data-table";
import {
  useAdminGovernoratesPaged,
  useToggleGovernorate,
} from "@/features/admin-geo/hooks/use-admin-geo";
import { getAdminGeoColumns } from "@/features/admin-geo/components/admin-geo-columns";
import { AdminDistrictsDrawer } from "@/features/admin-geo/components/admin-districts-drawer";
import type { AdminGovernorate } from "@/features/admin-geo/types";
import { useI18n } from "@/hooks/use-i18n";
import { ExportCsvButton } from "@/components/shared/export-csv-button";
import { serializeTableQueryParams } from "@/lib/table/table-contract";

export function AdminGeoTable() {
  const { queryState, setQueryState } = useUrlDataTableState({ pageSize: 20 });
  const { data, isLoading, isFetching, isError, refetch } =
    useAdminGovernoratesPaged(queryState);
  const toggleGovernorateMutation = useToggleGovernorate();
  const { t } = useI18n();

  const [selectedGovernorate, setSelectedGovernorate] =
    useState<AdminGovernorate | null>(null);

  const columns = useMemo(
    () =>
      getAdminGeoColumns({
        t,
        isBusy: toggleGovernorateMutation.isPending,
        onToggleGovernorate: (gov, nextActive) => {
          toggleGovernorateMutation.mutate({
            id: gov.id,
            isActive: nextActive,
          });
        },
        onOpenDistricts: (gov) => setSelectedGovernorate(gov),
      }),
    [t, toggleGovernorateMutation]
  );

  return (
    <>
      <DataTable<AdminGovernorate, unknown>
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
        globalSearchPlaceholder={t("adminGeo.searchPlaceholder")}
        getRowId={(row) => row.id}
        toolbarActions={
          <ExportCsvButton
            path="/admin/geo/governorates/export"
            name="governorates"
            query={serializeTableQueryParams(queryState)}
          />
        }
      />

      {selectedGovernorate ? (
        <AdminDistrictsDrawer
          governorate={selectedGovernorate}
          onClose={() => setSelectedGovernorate(null)}
        />
      ) : null}
    </>
  );
}
