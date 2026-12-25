"use client";

import { useI18n } from "@/hooks/use-i18n";
import type { AdminAuditEntry } from "@/types/admin-audit";

function pretty(value: string): string {
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}

/** Expandable old/new values of one audit row. */
export function AuditChangeDetails({ entry }: { entry: AdminAuditEntry }) {
  const { t } = useI18n();
  const parts = [
    { label: t("adminAudit.reason"), value: entry.reason },
    { label: t("adminAudit.details"), value: entry.details },
    { label: t("adminAudit.oldValue"), value: entry.oldValue },
    { label: t("adminAudit.newValue"), value: entry.newValue },
  ].filter((part): part is { label: string; value: string } => !!part.value);

  if (parts.length === 0) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  return (
    <details className="text-start text-xs">
      <summary className="flex min-h-11 cursor-pointer items-center text-primary sm:min-h-8">
        {t("adminAudit.showChanges")}
      </summary>
      <dl className="space-y-2">
        {parts.map((part) => (
          <div key={part.label}>
            <dt className="font-semibold text-muted-foreground">
              {part.label}
            </dt>
            <dd
              dir="auto"
              className="max-h-48 max-w-xs overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted p-2 font-mono"
            >
              {pretty(part.value)}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
