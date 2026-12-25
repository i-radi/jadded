"use client";

import { useMemo, useState } from "react";
import { DataTable, useUrlDataTableState } from "@/components/shared/data-table";
import {
  useAdminUsersPaged,
  useBanUser,
  useClearListingLimit,
  useReclassifyIndividual,
  useSetListingLimit,
  useReclassifyMerchant,
  useUnbanUser,
  useUpdateUserRole,
  useVerifyMerchant,
} from "@/features/admin-users/hooks/use-admin-users";
import { getAdminUserColumns } from "@/features/admin-users/components/admin-user-columns";
import {
  BanUserModal,
  UnbanUserModal,
  UpdateRoleModal,
} from "@/features/admin-users/components/admin-user-governance-modals";
import {
  MakeIndividualModal,
  RemoveListingLimitModal,
  SetListingLimitModal,
} from "@/features/admin-users/components/admin-user-limit-modals";
import type { AdminUser } from "@/features/admin-users/types";
import { useI18n } from "@/hooks/use-i18n";

interface AdminUsersTableProps {
  currentUserId?: string;
}

export function AdminUsersTable({ currentUserId }: AdminUsersTableProps) {
  const { queryState, setQueryState } = useUrlDataTableState({ pageSize: 10 });
  const { data, isLoading, isFetching, isError, refetch } =
    useAdminUsersPaged(queryState);
  const { t } = useI18n();

  const verifyMutation = useVerifyMerchant();
  const reclassifyMutation = useReclassifyMerchant();
  const banMutation = useBanUser();
  const unbanMutation = useUnbanUser();
  const updateRoleMutation = useUpdateUserRole();

  const [banTarget, setBanTarget] = useState<AdminUser | null>(null);
  const [unbanTarget, setUnbanTarget] = useState<AdminUser | null>(null);
  const [roleTarget, setRoleTarget] = useState<{
    user: AdminUser;
    targetRole: "Admin" | "User";
  } | null>(null);

  const setLimitMutation = useSetListingLimit();
  const clearLimitMutation = useClearListingLimit();
  const individualMutation = useReclassifyIndividual();
  const [accountAction, setAccountAction] = useState<{
    kind: "setLimit" | "removeLimit" | "individual";
    user: AdminUser;
  } | null>(null);

  const isBusy =
    setLimitMutation.isPending ||
    clearLimitMutation.isPending ||
    individualMutation.isPending ||
    verifyMutation.isPending ||
    reclassifyMutation.isPending ||
    banMutation.isPending ||
    unbanMutation.isPending ||
    updateRoleMutation.isPending;

  const columns = useMemo(
    () =>
      getAdminUserColumns({
        t,
        currentUserId,
        isBusy,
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
        onSetListingLimit: (user) =>
          setAccountAction({ kind: "setLimit", user }),
        onRemoveListingLimit: (user) =>
          setAccountAction({ kind: "removeLimit", user }),
        onMakeIndividual: (user) =>
          setAccountAction({ kind: "individual", user }),
        onBanUser: (user) => setBanTarget(user),
        onUnbanUser: (user) => setUnbanTarget(user),
        onUpdateRole: (user, targetRole) =>
          setRoleTarget({ user, targetRole }),
      }),
    [t, currentUserId, isBusy, verifyMutation, reclassifyMutation]
  );

  return (
    <>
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

      {accountAction?.kind === "setLimit" ? (
        <SetListingLimitModal
          user={accountAction.user}
          isPending={setLimitMutation.isPending}
          onClose={() => setAccountAction(null)}
          onConfirm={(body) =>
            setLimitMutation.mutateAsync({ id: accountAction.user.id, body })
          }
        />
      ) : null}

      {accountAction?.kind === "removeLimit" ? (
        <RemoveListingLimitModal
          user={accountAction.user}
          isPending={clearLimitMutation.isPending}
          onClose={() => setAccountAction(null)}
          onConfirm={(reason) =>
            clearLimitMutation.mutateAsync({
              id: accountAction.user.id,
              reason,
            })
          }
        />
      ) : null}

      {accountAction?.kind === "individual" ? (
        <MakeIndividualModal
          user={accountAction.user}
          isPending={individualMutation.isPending}
          onClose={() => setAccountAction(null)}
          onConfirm={(reason) =>
            individualMutation.mutateAsync({
              id: accountAction.user.id,
              reason,
            })
          }
        />
      ) : null}

      {banTarget ? (
        <BanUserModal
          user={banTarget}
          isPending={banMutation.isPending}
          onClose={() => setBanTarget(null)}
          onConfirm={async (reason) => {
            await banMutation.mutateAsync({
              id: banTarget.id,
              body: { reason },
            });
          }}
        />
      ) : null}

      {unbanTarget ? (
        <UnbanUserModal
          user={unbanTarget}
          isPending={unbanMutation.isPending}
          onClose={() => setUnbanTarget(null)}
          onConfirm={async (note) => {
            await unbanMutation.mutateAsync({
              id: unbanTarget.id,
              body: { note: note ?? null },
            });
          }}
        />
      ) : null}

      {roleTarget ? (
        <UpdateRoleModal
          user={roleTarget.user}
          targetRole={roleTarget.targetRole}
          isPending={updateRoleMutation.isPending}
          onClose={() => setRoleTarget(null)}
          onConfirm={async (reason) => {
            await updateRoleMutation.mutateAsync({
              id: roleTarget.user.id,
              body: {
                role: roleTarget.targetRole,
                reason: reason ?? null,
              },
            });
          }}
        />
      ) : null}
    </>
  );
}
