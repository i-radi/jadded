"use client";

import { useMemo, useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import { useI18n } from "@/hooks/use-i18n";
import { ExportCsvButton } from "@/components/shared/export-csv-button";
import { getAdminPlanColumns } from "@/features/admin-plans/components/admin-plan-columns";
import { AdminPlanModal } from "@/features/admin-plans/components/admin-plan-modal";
import {
  useAdminPlans,
  useUpdatePlan,
} from "@/features/admin-plans/hooks/use-admin-plans";
import type { AdminPlan } from "@/features/admin-plans/types";

export function AdminPlansTable() {
  const { lang, t } = useI18n();
  const { data, isLoading, isFetching, isError, refetch } = useAdminPlans();
  const updateMutation = useUpdatePlan();
  const [editTarget, setEditTarget] = useState<AdminPlan | null>(null);

  const columns = useMemo(
    () => getAdminPlanColumns({ t, lang, onEdit: setEditTarget }),
    [lang, t]
  );

  return (
    <>
      <DataTable<AdminPlan, unknown>
        mode="client"
        columns={columns}
        data={data ?? []}
        isLoading={isLoading}
        isFetching={isFetching}
        isError={isError}
        errorMessage={t("adminPlans.loadError")}
        onRetry={() => refetch()}
        enableColumnFilters={false}
        enableGlobalSearch={false}
        pageSizeOptions={[10, 20]}
        defaultPageSize={10}
        getRowId={(row) => row.id}
        toolbarActions={
          <ExportCsvButton
            path="/admin/subscriptions/plans/export"
            name="plans"
          />
        }
      />

      {editTarget ? (
        <AdminPlanModal
          key={editTarget.id}
          plan={editTarget}
          isPending={updateMutation.isPending}
          onClose={() => setEditTarget(null)}
          onSubmitPayload={async (payload) => {
            await updateMutation.mutateAsync({
              id: editTarget.id,
              body: payload,
            });
          }}
        />
      ) : null}
    </>
  );
}
