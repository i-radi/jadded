"use client";

import { useMemo } from "react";
import { DataTable, useUrlDataTableState } from "@/components/shared/data-table";
import { ExportCsvButton } from "@/components/shared/export-csv-button";
import { useI18n } from "@/hooks/use-i18n";
import { toAuditQuery } from "@/features/admin-audit/api/admin-audit-api";
import { getAdminAuditColumns } from "@/features/admin-audit/components/admin-audit-columns";
import { AuditFiltersForm } from "@/features/admin-audit/components/audit-filters-form";
import {
  useAuditActions,
  useAuditFilters,
  useAuditPaged,
} from "@/features/admin-audit/hooks/use-admin-audit";
import type { AdminAuditEntry } from "@/types/admin-audit";

export function AdminAuditTable() {
  const { queryState, setQueryState } = useUrlDataTableState({
    pageSize: 20,
    sortBy: "createdAt",
    sortDir: "desc",
  });
  const [filters, setFilters] = useAuditFilters();
  const { data, isLoading, isFetching, isError, refetch } = useAuditPaged(
    queryState,
    filters
  );
  const { data: actions = [] } = useAuditActions();
  const { lang, t } = useI18n();
  const columns = useMemo(() => getAdminAuditColumns({ t, lang }), [t, lang]);

  return (
    <div className="space-y-4">
      <AuditFiltersForm
        key={JSON.stringify(filters)}
        filters={filters}
        actions={actions}
        onApply={(next) => {
          setFilters(next);
          setQueryState({ ...queryState, page: 1 });
        }}
      />
      <DataTable<AdminAuditEntry, unknown>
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
        enableColumnFilters={false}
        enableGlobalSearch={false}
        pageSizeOptions={[10, 20, 50]}
        defaultPageSize={20}
        getRowId={(row) => row.id}
        extraActiveFilterCount={Object.values(filters).filter(Boolean).length}
        onResetExtraFilters={() => setFilters(null)}
        toolbarActions={
          <ExportCsvButton
            path="/admin/audit/export"
            name="audit"
            query={toAuditQuery(queryState, filters)}
          />
        }
      />
    </div>
  );
}
