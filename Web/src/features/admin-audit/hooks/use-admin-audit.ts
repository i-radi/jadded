"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { parseAsString, useQueryStates } from "nuqs";
import type { DataTableQueryParams } from "@/lib/table/table-contract";
import { adminAuditApi } from "@/features/admin-audit/api/admin-audit-api";
import type { AuditFilters } from "@/features/admin-audit/types";

const FILTER_PARSERS = {
  actor: parseAsString.withDefault(""),
  action: parseAsString.withDefault(""),
  entityType: parseAsString.withDefault(""),
  entityId: parseAsString.withDefault(""),
  from: parseAsString.withDefault(""),
  to: parseAsString.withDefault(""),
};

export function useAuditFilters() {
  const [filters, setFilters] = useQueryStates(FILTER_PARSERS, {
    history: "replace",
  });
  const update = (next: AuditFilters | null) => {
    void setFilters(
      next
        ? {
            actor: next.actor || null,
            action: next.action || null,
            entityType: next.entityType || null,
            entityId: next.entityId || null,
            from: next.from || null,
            to: next.to || null,
          }
        : null
    );
  };
  return [filters, update] as const;
}

export function useAuditPaged(
  params: DataTableQueryParams,
  filters: AuditFilters
) {
  return useQuery({
    queryKey: ["admin-audit", "paged", params, filters],
    queryFn: () => adminAuditApi.listPaged(params, filters),
    placeholderData: keepPreviousData,
  });
}

export function useAuditActions() {
  return useQuery({
    queryKey: ["admin-audit", "actions"],
    queryFn: adminAuditApi.listActions,
  });
}
