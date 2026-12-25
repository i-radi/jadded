import type { ColumnDef } from "@tanstack/react-table";
import { AuditChangeDetails } from "@/components/shared/audit-change-details";
import { Badge } from "@/components/ui/badge";
import type { TranslateFn, WebLang } from "@/lib/i18n";
import { formatDateTime } from "@/lib/i18n/format";
import { SYSTEM_ACTOR_ID, type AdminAuditEntry } from "@/types/admin-audit";

export function getAdminAuditColumns({
  t,
  lang,
}: {
  t: TranslateFn;
  lang: WebLang;
}): ColumnDef<AdminAuditEntry>[] {
  return [
    {
      accessorKey: "createdAt",
      header: t("adminAudit.colWhen"),
      cell: ({ row }) => (
        <span dir="ltr" className="whitespace-nowrap font-mono text-xs">
          {formatDateTime(row.original.createdAt, lang)}
        </span>
      ),
    },
    {
      id: "actor",
      header: t("adminAudit.actor"),
      enableSorting: false,
      cell: ({ row }) => {
        const { actorId, actorName, actorEmail } = row.original;
        if (actorId === SYSTEM_ACTOR_ID) {
          return <span className="text-sm">{t("adminAudit.system")}</span>;
        }
        return (
          <div className="text-start">
            <p className="text-sm">
              {actorName ?? t("adminAudit.deletedAccount")}
            </p>
            <p className="font-mono text-[10px] break-all text-muted-foreground">
              {actorName ? actorEmail : actorId}
            </p>
          </div>
        );
      },
    },
    {
      id: "action",
      header: t("adminAudit.action"),
      enableSorting: false,
      cell: ({ row }) => (
        <Badge variant="outline" className="font-mono text-[10px]">
          {row.original.action}
        </Badge>
      ),
    },
    {
      id: "entity",
      header: t("adminAudit.entity"),
      enableSorting: false,
      cell: ({ row }) => (
        <div className="text-start">
          <p className="text-xs">{row.original.entityType}</p>
          <p
            dir="ltr"
            className="max-w-40 font-mono text-[10px] break-all text-muted-foreground"
          >
            {row.original.entityId}
          </p>
        </div>
      ),
    },
    {
      id: "changes",
      header: t("adminAudit.changes"),
      enableSorting: false,
      cell: ({ row }) => <AuditChangeDetails entry={row.original} />,
    },
  ];
}
