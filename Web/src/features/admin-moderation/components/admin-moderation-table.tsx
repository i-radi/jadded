"use client";

import { useMemo, useState } from "react";
import { DataTable, useUrlDataTableState } from "@/components/shared/data-table";
import { useModerationQueuePaged } from "@/features/admin-moderation/hooks/use-admin-moderation";
import { getAdminModerationColumns } from "@/features/admin-moderation/components/admin-moderation-columns";
import { ModerationReviewDrawer } from "@/features/admin-moderation/components/moderation-review-drawer";
import type { ModerationQueueItem } from "@/features/admin-moderation/types";
import { useI18n } from "@/hooks/use-i18n";
import { ExportCsvButton } from "@/components/shared/export-csv-button";
import { serializeTableQueryParams } from "@/lib/table/table-contract";

export function AdminModerationTable() {
  const { queryState, setQueryState } = useUrlDataTableState({
    pageSize: 20,
    sortBy: "reviewEnteredAt",
    sortDir: "asc",
  });
  const { data, isLoading, isFetching, isError, refetch } =
    useModerationQueuePaged(queryState);
  const { lang, t } = useI18n();

  const [selectedItem, setSelectedItem] = useState<ModerationQueueItem | null>(
    null
  );

  const columns = useMemo(
    () =>
      getAdminModerationColumns({
        lang,
        t,
        onReview: (item) => setSelectedItem(item),
      }),
    [lang, t]
  );

  return (
    <>
      <DataTable<ModerationQueueItem, unknown>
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
        globalSearchPlaceholder={t("adminModeration.searchPlaceholder")}
        getRowId={(row) => row.id}
        toolbarActions={
          <ExportCsvButton
            path="/admin/listings/moderation/export"
            name="moderation"
            query={serializeTableQueryParams(queryState)}
          />
        }
      />

      {selectedItem ? (
        <ModerationReviewDrawer
          item={selectedItem}
          onClose={() => setSelectedItem(null)}
        />
      ) : null}
    </>
  );
}
