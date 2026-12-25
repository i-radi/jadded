"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { useI18n } from "@/hooks/use-i18n";
import {
  AUDIT_ENTITY_TYPES,
  type AuditFilters,
} from "@/features/admin-audit/types";

/** Give it a `key` of the applied filters so a reset refills the fields. */
export function AuditFiltersForm({
  filters,
  actions,
  onApply,
}: {
  filters: AuditFilters;
  actions: string[];
  onApply: (next: AuditFilters) => void;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(filters);
  const selected = draft.action ? draft.action.split(",") : [];
  const badRange = !!draft.from && !!draft.to && draft.from > draft.to;
  const set = (patch: Partial<AuditFilters>) =>
    setDraft((current) => ({ ...current, ...patch }));

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!badRange) onApply(draft);
  };

  return (
    <form
      onSubmit={onSubmit}
      className="grid gap-3 rounded-xl border border-border bg-card p-4 text-start sm:grid-cols-2 lg:grid-cols-3"
    >
      <div className="space-y-1.5">
        <Label htmlFor="audit-actor">{t("adminAudit.actor")}</Label>
        <Input
          id="audit-actor"
          className="h-11"
          placeholder={t("adminAudit.actorHint")}
          value={draft.actor}
          onChange={(e) => set({ actor: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="audit-entity-type">{t("adminAudit.entityType")}</Label>
        <Select
          id="audit-entity-type"
          className="h-11"
          value={draft.entityType}
          onChange={(e) => set({ entityType: e.target.value })}
        >
          <option value="">{t("listings.statusAll")}</option>
          {AUDIT_ENTITY_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="audit-entity-id">{t("adminAudit.entityId")}</Label>
        <Input
          id="audit-entity-id"
          dir="ltr"
          className="h-11"
          value={draft.entityId}
          onChange={(e) => set({ entityId: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="audit-from">{t("adminAudit.from")}</Label>
        <Input
          id="audit-from"
          type="date"
          className="h-11"
          value={draft.from}
          onChange={(e) => set({ from: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="audit-to">{t("adminAudit.to")}</Label>
        <Input
          id="audit-to"
          type="date"
          className="h-11"
          aria-invalid={badRange}
          value={draft.to}
          onChange={(e) => set({ to: e.target.value })}
        />
        {badRange ? (
          <p className="text-xs text-destructive">{t("adminAudit.badRange")}</p>
        ) : null}
      </div>

      <details className="min-w-0 self-end">
        <summary className="flex min-h-11 cursor-pointer items-center rounded-md border border-input px-3 text-sm">
          {t("adminAudit.actions")} ({selected.length})
        </summary>
        <div className="mt-2 max-h-56 overflow-auto rounded-md border border-border p-2">
          {actions.map((action) => (
            <label
              key={action}
              className="flex min-h-11 items-center gap-2 break-all font-mono text-xs"
            >
              <Checkbox
                checked={selected.includes(action)}
                onCheckedChange={(checked) =>
                  set({
                    action: (checked
                      ? [...selected, action]
                      : selected.filter((item) => item !== action)
                    ).join(","),
                  })
                }
              />
              {action}
            </label>
          ))}
        </div>
      </details>

      <div className="sm:col-span-2 lg:col-span-3">
        <Button type="submit" className="min-h-11" disabled={badRange}>
          {t("adminAudit.apply")}
        </Button>
      </div>
    </form>
  );
}
