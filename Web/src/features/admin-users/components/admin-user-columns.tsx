import type { ColumnDef } from "@tanstack/react-table";
import { BadgeCheck, Building2, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AdminUser } from "@/features/admin-users/types";

interface AdminUserColumnActions {
  onVerifyMerchant: (user: AdminUser, verified: boolean) => void;
  onReclassifyMerchant: (user: AdminUser) => void;
  isBusy?: boolean;
}

export function getAdminUserColumns(
  actions: AdminUserColumnActions
): ColumnDef<AdminUser>[] {
  return [
    {
      accessorKey: "fullName",
      header: "الاسم",
      meta: {
        label: "الاسم",
        filterVariant: "text",
        filterPlaceholder: "بحث بالاسم...",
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
      header: "الموبايل / واتساب",
      meta: {
        label: "الموبايل",
        filterVariant: "text",
        filterPlaceholder: "بحث بالرقم...",
      },
      cell: ({ row }) => (
        <span dir="ltr" className="font-mono text-xs text-muted-foreground">
          {row.original.phoneNumber ?? "—"}
        </span>
      ),
    },
    {
      accessorKey: "accountType",
      header: "نوع الحساب",
      meta: {
        label: "نوع الحساب",
        filterVariant: "select",
        filterOptions: [
          { label: "فرد (من بيت لبيت)", value: "Individual" },
          { label: "تاجر / معرض", value: "Merchant" },
        ],
      },
      cell: ({ row }) => {
        const isMerchant = row.original.accountType === "Merchant";
        return (
          <div className="space-y-1 text-start">
            <Badge variant={isMerchant ? "default" : "secondary"}>
              {isMerchant ? "تاجر" : "فرد"}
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
      header: "توثيق التاجر",
      meta: {
        label: "توثيق التاجر",
        filterVariant: "boolean",
      },
      cell: ({ row }) =>
        row.original.isVerifiedMerchant ? (
          <Badge className="gap-1">
            <BadgeCheck className="size-3.5" />
            تاجر موثّق
          </Badge>
        ) : (
          <span className="text-xs text-muted-foreground">غير موثّق</span>
        ),
    },
    {
      id: "actions",
      header: "إجراءات",
      enableSorting: false,
      cell: ({ row }) => {
        const user = row.original;
        const isMerchant = user.accountType === "Merchant";

        return (
          <div className="flex flex-wrap items-center gap-2">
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
                {user.isVerifiedMerchant ? "إلغاء التوثيق" : "توثيق التاجر"}
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                disabled={actions.isBusy || user.role === "Admin"}
                onClick={() => actions.onReclassifyMerchant(user)}
              >
                <Building2 className="size-3.5" />
                تحويل لتاجر
              </Button>
            )}
            {user.isBanned ? (
              <Badge variant="destructive" className="gap-1">
                <ShieldAlert className="size-3" />
                محظور
              </Badge>
            ) : null}
          </div>
        );
      },
    },
  ];
}
