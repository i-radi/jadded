import type { ColumnDef } from "@tanstack/react-table";
import {
  BadgeCheck,
  Building2,
  MailCheck,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserCog,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { TranslateFn, WebLang } from "@/lib/i18n";
import type { AdminUser } from "@/features/admin-users/types";
import { formatDate } from "@/lib/i18n/format";

interface AdminUserColumnActions {
  t: TranslateFn;
  lang: WebLang;
  currentUserId?: string;
  onVerifyMerchant: (user: AdminUser, verified: boolean) => void;
  onReclassifyMerchant: (user: AdminUser) => void;
  onBanUser: (user: AdminUser) => void;
  onUnbanUser: (user: AdminUser) => void;
  onUpdateRole: (user: AdminUser, targetRole: "Admin" | "User") => void;
  onSetListingLimit: (user: AdminUser) => void;
  onRemoveListingLimit: (user: AdminUser) => void;
  onMakeIndividual: (user: AdminUser) => void;
  onVerifyPhone: (user: AdminUser) => void;
  onClearPhone: (user: AdminUser) => void;
  onDeleteAccount: (user: AdminUser) => void;
  isBusy?: boolean;
}

export function getAdminUserColumns(
  actions: AdminUserColumnActions
): ColumnDef<AdminUser>[] {
  return [
    {
      accessorKey: "fullName",
      header: actions.t("adminUsers.colName"),
      meta: {
        label: actions.t("adminUsers.colName"),
        filterVariant: "text",
        filterPlaceholder: actions.t("adminUsers.searchByName"),
      },
      cell: ({ row }) => (
        <div className="min-w-[160px] text-start">
          <p className="font-medium text-foreground">{row.original.fullName}</p>
          <p className="text-xs text-muted-foreground">{row.original.email}</p>
        </div>
      ),
    },
    {
      accessorKey: "phoneNumber",
      header: actions.t("adminUsers.colPhone"),
      meta: {
        label: actions.t("adminUsers.colPhoneShort"),
        filterVariant: "text",
        filterPlaceholder: actions.t("adminUsers.searchByPhone"),
      },
      cell: ({ row }) => (
        <div className="space-y-1 text-start">
          <span dir="ltr" className="font-mono text-xs text-muted-foreground">
            {row.original.phoneNumber ?? "—"}
          </span>
          {row.original.phoneNumber && row.original.isPhoneVerified ? (
            <Badge variant="secondary">{actions.t("account.phoneVerified")}</Badge>
          ) : null}
        </div>
      ),
    },
    {
      accessorKey: "accountType",
      header: actions.t("adminUsers.colAccountType"),
      meta: {
        label: actions.t("adminUsers.colAccountType"),
        filterVariant: "select",
        filterOptions: [
          { label: actions.t("adminUsers.filterIndividual"), value: "Individual" },
          { label: actions.t("adminUsers.filterMerchant"), value: "Merchant" },
        ],
      },
      cell: ({ row }) => {
        const isMerchant = row.original.accountType === "Merchant";
        return (
          <div className="space-y-1 text-start">
            <Badge variant={isMerchant ? "default" : "secondary"}>
              {isMerchant
                ? actions.t("adminUsers.typeMerchant")
                : actions.t("adminUsers.typeIndividual")}
            </Badge>
            {row.original.showroomName ? (
              <p className="text-xs text-muted-foreground">
                {row.original.showroomName}
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      accessorKey: "isVerifiedMerchant",
      header: actions.t("adminUsers.colMerchantVerification"),
      meta: {
        label: actions.t("adminUsers.colMerchantVerification"),
        filterVariant: "boolean",
      },
      cell: ({ row }) =>
        row.original.isVerifiedMerchant ? (
          <Badge className="gap-1">
            <BadgeCheck className="size-3.5" />
            {actions.t("adminUsers.merchantVerified")}
          </Badge>
        ) : (
          <span className="text-xs text-muted-foreground">
            {actions.t("adminUsers.merchantUnverified")}
          </span>
        ),
    },
    {
      accessorKey: "role",
      header: actions.t("adminUsers.colRole"),
      meta: {
        label: actions.t("adminUsers.colRole"),
        filterVariant: "select",
        filterOptions: [
          { label: actions.t("adminUsers.roleAdmin"), value: "Admin" },
          { label: actions.t("adminUsers.roleUser"), value: "User" },
        ],
      },
      cell: ({ row }) => {
        const isAdmin = row.original.role === "Admin";
        return (
          <Badge variant={isAdmin ? "default" : "secondary"} className="gap-1">
            {isAdmin ? <Shield className="size-3" /> : null}
            {isAdmin
              ? actions.t("adminUsers.roleAdmin")
              : actions.t("adminUsers.roleUser")}
          </Badge>
        );
      },
    },
    {
      accessorKey: "isEmailVerified",
      header: actions.t("adminUsers.colEmailVerified"),
      meta: {
        label: actions.t("adminUsers.colEmailVerified"),
        filterVariant: "boolean",
      },
      cell: ({ row }) =>
        row.original.isEmailVerified ? (
          <Badge variant="secondary" className="gap-1">
            <MailCheck className="size-3" />
            {actions.t("adminUsers.verified")}
          </Badge>
        ) : (
          <span className="text-xs text-muted-foreground">
            {actions.t("adminUsers.unverified")}
          </span>
        ),
    },
    {
      accessorKey: "isBanned",
      header: actions.t("adminUsers.colStatus"),
      meta: {
        label: actions.t("adminUsers.colStatus"),
        filterVariant: "boolean",
      },
      cell: ({ row }) => {
        const user = row.original;
        if (!user.isBanned) {
          return (
            <Badge variant="secondary">
              {actions.t("adminUsers.statusActive")}
            </Badge>
          );
        }
        return (
          <div className="space-y-1 text-start" title={user.banReason ?? undefined}>
            <Badge variant="destructive" className="gap-1">
              <ShieldAlert className="size-3" />
              {actions.t("adminUsers.statusBanned")}
            </Badge>
            {user.banReason ? (
              <p className="max-w-[180px] truncate text-xs text-muted-foreground">
                {user.banReason}
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      accessorKey: "signupUtmSource",
      header: actions.t("adminUsers.colSource"),
      enableSorting: false,
      meta: {
        label: actions.t("adminUsers.colSource"),
        filterVariant: "text",
        filterField: "utmSource",
      },
      cell: ({ row }) => {
        const { signupUtmSource, signupUtmMedium } = row.original;
        return (
          <span dir="ltr" className="text-xs text-muted-foreground">
            {[signupUtmSource, signupUtmMedium].filter(Boolean).join(" / ") || "—"}
          </span>
        );
      },
    },
    {
      accessorKey: "signupUtmCampaign",
      header: actions.t("adminUsers.colCampaign"),
      enableSorting: false,
      meta: {
        label: actions.t("adminUsers.colCampaign"),
        filterVariant: "text",
        filterField: "utmCampaign",
      },
      cell: ({ row }) => (
        <span
          dir="ltr"
          title={row.original.signupUtmContent ?? undefined}
          className="block max-w-[180px] truncate text-xs text-muted-foreground"
        >
          {row.original.signupUtmCampaign || "—"}
        </span>
      ),
    },
    {
      accessorKey: "usedListingSlots",
      header: actions.t("adminUsers.colListingLimit"),
      enableSorting: false,
      meta: { label: actions.t("adminUsers.colListingLimit") },
      cell: ({ row }) => {
        const user = row.original;
        return (
          <div className="space-y-1 text-start">
            <p className="text-xs text-muted-foreground">
              <span dir="ltr">
                {user.usedListingSlots ?? "—"} /{" "}
                {user.effectiveListingLimit === null
                  ? actions.t("adminUsers.unlimited")
                  : (user.effectiveListingLimit ?? "—")}
              </span>
            </p>
            {user.listingLimitOverride != null ? (
              <Badge variant="warning">
                {actions.t("adminUsers.overrideBadge")}
                {user.listingLimitOverrideUntil
                  ? ` ${formatDate(user.listingLimitOverrideUntil, actions.lang)}`
                  : ""}
              </Badge>
            ) : null}
          </div>
        );
      },
    },
    {
      id: "actions",
      header: actions.t("adminUsers.colActions"),
      enableSorting: false,
      cell: ({ row }) => {
        const user = row.original;
        const isMerchant = user.accountType === "Merchant";
        const isSelf =
          !!actions.currentUserId && user.id === actions.currentUserId;
        const isAdmin = user.role === "Admin";

        return (
          <div className="flex min-w-[22rem] flex-wrap items-center gap-2">
            {isMerchant ? (
              <Button
                size="sm"
                variant={user.isVerifiedMerchant ? "outline" : "default"}
                disabled={actions.isBusy}
                onClick={() =>
                  actions.onVerifyMerchant(user, !user.isVerifiedMerchant)
                }
              >
                <BadgeCheck className="size-3.5" />
                {user.isVerifiedMerchant
                  ? actions.t("adminUsers.unverifyAction")
                  : actions.t("adminUsers.verifyMerchantAction")}
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                disabled={actions.isBusy || isAdmin}
                onClick={() => actions.onReclassifyMerchant(user)}
              >
                <Building2 className="size-3.5" />
                {actions.t("adminUsers.makeMerchantAction")}
              </Button>
            )}

            {user.isBanned ? (
              <Button
                size="sm"
                variant="outline"
                disabled={actions.isBusy}
                onClick={() => actions.onUnbanUser(user)}
              >
                <ShieldCheck className="size-3.5" />
                {actions.t("adminUsers.unbanAction")}
              </Button>
            ) : (
              <Button
                size="sm"
                variant="destructive"
                disabled={actions.isBusy || isAdmin || isSelf}
                onClick={() => actions.onBanUser(user)}
              >
                <ShieldAlert className="size-3.5" />
                {actions.t("adminUsers.banAction")}
              </Button>
            )}

            <Button
              size="sm"
              variant="outline"
              disabled={actions.isBusy || isAdmin || user.isBanned}
              onClick={() => actions.onSetListingLimit(user)}
            >
              {actions.t("adminUsers.setLimitAction")}
            </Button>

            {user.listingLimitOverride != null ? (
              <Button
                size="sm"
                variant="outline"
                disabled={actions.isBusy}
                onClick={() => actions.onRemoveListingLimit(user)}
              >
                {actions.t("adminUsers.removeLimitAction")}
              </Button>
            ) : null}

            {isMerchant ? (
              <Button
                size="sm"
                variant="outline"
                disabled={actions.isBusy}
                onClick={() => actions.onMakeIndividual(user)}
              >
                {actions.t("adminUsers.makeIndividualAction")}
              </Button>
            ) : null}

            {user.phoneNumber && !user.isPhoneVerified ? (
              <Button
                size="sm"
                variant="outline"
                disabled={actions.isBusy}
                onClick={() => actions.onVerifyPhone(user)}
              >
                {actions.t("adminUsers.verifyPhoneAction")}
              </Button>
            ) : null}

            {user.phoneNumber ? (
              <Button
                size="sm"
                variant="outline"
                disabled={actions.isBusy}
                onClick={() => actions.onClearPhone(user)}
              >
                {actions.t("adminUsers.clearPhoneAction")}
              </Button>
            ) : null}

            <Button
              size="sm"
              variant="outline"
              disabled={actions.isBusy || isSelf}
              onClick={() =>
                actions.onUpdateRole(user, isAdmin ? "User" : "Admin")
              }
            >
              <UserCog className="size-3.5" />
              {isAdmin
                ? actions.t("adminUsers.demoteAction")
                : actions.t("adminUsers.promoteAction")}
            </Button>

            <Button
              size="sm"
              variant="destructive"
              disabled={actions.isBusy || isAdmin || isSelf}
              onClick={() => actions.onDeleteAccount(user)}
            >
              {actions.t("adminUsers.deleteAccountAction")}
            </Button>
          </div>
        );
      },
    },
  ];
}
