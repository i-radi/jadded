"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { DataTable, useUrlDataTableState } from "@/components/shared/data-table";
import { Button } from "@/components/ui/button";
import {
  useAdminCategoriesPaged,
  useAdminRootCategories,
  useCreateCategory,
  useToggleCategoryStatus,
  useUpdateCategory,
} from "@/features/admin-categories/hooks/use-admin-categories";
import { getAdminCategoryColumns } from "@/features/admin-categories/components/admin-category-columns";
import { AdminCategoryModal } from "@/features/admin-categories/components/admin-category-modal";
import type { AdminCategory } from "@/features/admin-categories/types";
import { useI18n } from "@/hooks/use-i18n";
import { ExportCsvButton } from "@/components/shared/export-csv-button";
import { serializeTableQueryParams } from "@/lib/table/table-contract";

export function AdminCategoriesTable() {
  const { queryState, setQueryState } = useUrlDataTableState({ pageSize: 20 });
  const { data, isLoading, isFetching, isError, refetch } =
    useAdminCategoriesPaged(queryState);
  const createMutation = useCreateCategory();
  const updateMutation = useUpdateCategory();
  const toggleStatusMutation = useToggleCategoryStatus();
  const { lang, t } = useI18n();

  const [modalState, setModalState] = useState<
    { mode: "create" } | { mode: "edit"; category: AdminCategory } | null
  >(null);

  const { data: rootCategories = [] } = useAdminRootCategories();

  const isBusy =
    createMutation.isPending ||
    updateMutation.isPending ||
    toggleStatusMutation.isPending;

  const columns = useMemo(
    () =>
      getAdminCategoryColumns({
        lang,
        t,
        isBusy,
        onEdit: (category) => setModalState({ mode: "edit", category }),
        onToggleStatus: (category, nextActive) => {
          toggleStatusMutation.mutate({
            id: category.id,
            isActive: nextActive,
          });
        },
      }),
    [isBusy, lang, t, toggleStatusMutation]
  );

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setModalState({ mode: "create" })}>
          <Plus className="size-4" />
          {t("adminCategories.createBtn")}
        </Button>
      </div>

      <DataTable<AdminCategory, unknown>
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
        globalSearchPlaceholder={t("adminCategories.searchPlaceholder")}
        getRowId={(row) => row.id}
        toolbarActions={
          <ExportCsvButton
            path="/admin/categories/export"
            name="categories"
            query={serializeTableQueryParams(queryState)}
          />
        }
      />

      {modalState ? (
        <AdminCategoryModal
          category={modalState.mode === "edit" ? modalState.category : null}
          rootCategories={rootCategories}
          isPending={createMutation.isPending || updateMutation.isPending}
          onClose={() => setModalState(null)}
          onSubmitPayload={async (payload) => {
            if (modalState.mode === "edit") {
              await updateMutation.mutateAsync({
                id: modalState.category.id,
                body: payload,
              });
            } else {
              await createMutation.mutateAsync(payload);
            }
          }}
        />
      ) : null}
    </div>
  );
}
