"use client";

import { useMemo, useState } from "react";
import { DataTable, useUrlDataTableState } from "@/components/shared/data-table";
import {
  useAdminUsersPaged,
  useBanUser,
  useClearListingLimit,
  useClearPhone,
  useDeleteUserAccount,
  useVerifyPhone,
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
  ClearPhoneModal,
  DeleteUserAccountModal,
  MakeIndividualModal,
  MakeMerchantModal,
  VerifyPhoneModal,
  RemoveListingLimitModal,
  SetListingLimitModal,
} from "@/features/admin-users/components/admin-user-limit-modals";
import type { AdminUser } from "@/features/admin-users/types";
import { useI18n } from "@/hooks/use-i18n";
import { ExportCsvButton } from "@/components/shared/export-csv-button";
import { serializeTableQueryParams } from "@/lib/table/table-contract";

interface AdminUsersTableProps {
  currentUserId?: string;
}

export function AdminUsersTable({ currentUserId }: AdminUsersTableProps) {
  const { queryState, setQueryState } = useUrlDataTableState({ pageSize: 10 });
  const { data, isLoading, isFetching, isError, refetch } =
    useAdminUsersPaged(queryState);
  const { lang, t } = useI18n();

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
    kind:
      | "setLimit"
      | "removeLimit"
      | "individual"
      | "merchant"
      | "verifyPhone"
      | "clearPhone"
      | "deleteAccount";
    user: AdminUser;
  } | null>(null);

  const verifyPhoneMutation = useVerifyPhone();
  const clearPhoneMutation = useClearPhone();
  const deleteAccountMutation = useDeleteUserAccount();

  const isBusy =
    verifyPhoneMutation.isPending ||
    clearPhoneMutation.isPending ||
    deleteAccountMutation.isPending ||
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
        lang,
        currentUserId,
        isBusy,
        onVerifyMerchant: (user, verified) => {
          verifyMutation.mutate({
            userId: user.id,
            verified,
            note: verified ? "Verified via Admin Portal" : "Unverified by Admin",
          });
        },
        onReclassifyMerchant: (user) =>
          setAccountAction({ kind: "merchant", user }),
        onVerifyPhone: (user) =>
          setAccountAction({ kind: "verifyPhone", user }),
        onClearPhone: (user) =>
          setAccountAction({ kind: "clearPhone", user }),
        onDeleteAccount: (user) =>
          setAccountAction({ kind: "deleteAccount", user }),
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
    [t, currentUserId, isBusy, verifyMutation, lang]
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
        globalSearchPlaceholder={t("adminUsers.searchPlaceholder")}
        getRowId={(row) => row.id}
        toolbarActions={
          <ExportCsvButton
            path="/admin/users/export"
            name="users"
            query={serializeTableQueryParams(queryState)}
          />
        }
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

      {accountAction?.kind === "merchant" ? (
        <MakeMerchantModal
          user={accountAction.user}
          isPending={reclassifyMutation.isPending}
          onClose={() => setAccountAction(null)}
          onConfirm={() =>
            reclassifyMutation.mutateAsync({
              userId: accountAction.user.id,
              reason: "Reclassified by Admin due to commercial activity",
            })
          }
        />
      ) : null}

      {accountAction?.kind === "verifyPhone" ? (
        <VerifyPhoneModal
          user={accountAction.user}
          isPending={verifyPhoneMutation.isPending}
          onClose={() => setAccountAction(null)}
          onConfirm={(reason) =>
            verifyPhoneMutation.mutateAsync({
              id: accountAction.user.id,
              reason,
            })
          }
        />
      ) : null}

      {accountAction?.kind === "clearPhone" ? (
        <ClearPhoneModal
          user={accountAction.user}
          isPending={clearPhoneMutation.isPending}
          onClose={() => setAccountAction(null)}
          onConfirm={(reason) =>
            clearPhoneMutation.mutateAsync({
              id: accountAction.user.id,
              reason,
            })
          }
        />
      ) : null}

      {accountAction?.kind === "deleteAccount" ? (
        <DeleteUserAccountModal
          user={accountAction.user}
          isPending={deleteAccountMutation.isPending}
          onClose={() => setAccountAction(null)}
          onConfirm={(reason) =>
            deleteAccountMutation.mutateAsync({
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
