"use client";

import { useMemo } from "react";
import { DataTable, useUrlDataTableState } from "@/components/shared/data-table";
import {
  useAdminUsersPaged,
  useReclassifyMerchant,
  useVerifyMerchant,
} from "@/features/admin-users/hooks/use-admin-users";
import { getAdminUserColumns } from "@/features/admin-users/components/admin-user-columns";
import type { AdminUser } from "@/features/admin-users/types";

export function AdminUsersTable() {
  const { queryState, setQueryState } = useUrlDataTableState({ pageSize: 10 });
  const { data, isLoading, isFetching, isError, refetch } =
    useAdminUsersPaged(queryState);
  const verifyMutation = useVerifyMerchant();
  const reclassifyMutation = useReclassifyMerchant();

  const columns = useMemo(
    () =>
      getAdminUserColumns({
        isBusy: verifyMutation.isPending || reclassifyMutation.isPending,
        onVerifyMerchant: (user, verified) => {
          verifyMutation.mutate({
            userId: user.id,
            verified,
            note: verified ? "Verified via Admin Portal" : "Unverified by Admin",
          });
        },
        onReclassifyMerchant: (user) => {
          reclassifyMutation.mutate({
            userId: user.id,
            reason: "Reclassified by Admin due to commercial activity",
          });
        },
      }),
    [verifyMutation, reclassifyMutation]
  );

  return (
    <DataTable<AdminUser, unknown>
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
      defaultPageSize={10}
      globalSearchPlaceholder="ابحث بالاسم أو البريد أو رقم الموبايل..."
      getRowId={(row) => row.id}
    />
  );
}
