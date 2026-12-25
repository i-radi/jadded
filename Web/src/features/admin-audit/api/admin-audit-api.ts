import { env } from "@/config/env";
import { apiClient } from "@/lib/api/http-client";
import {
  applyClientSideQuery,
  type DataTableQueryParams,
} from "@/lib/table/table-contract";
import { SYSTEM_ACTOR_ID, type AdminAuditEntry } from "@/types/admin-audit";
import type { PaginatedResponse } from "@/types/common";
import type { AuditFilters } from "@/features/admin-audit/types";

/** The audit endpoint has its own parameters, not the generic table filters. */
export function toAuditQuery(
  params: DataTableQueryParams,
  filters: AuditFilters
): Record<string, string | number | undefined> {
  const actor = filters.actor.trim();
  return {
    page: params.page,
    pageSize: params.pageSize,
    actor:
      actor.toLowerCase() === "system" ? SYSTEM_ACTOR_ID : actor || undefined,
    action: filters.action || undefined,
    entityType: filters.entityType || undefined,
    entityId: filters.entityId.trim() || undefined,
    from: filters.from || undefined,
    to: filters.to || undefined,
    sortDir: params.sortDir ?? "desc",
  };
}

const DEMO_ENTRIES: AdminAuditEntry[] = [
  {
    id: "aud-demo-1",
    createdAt: "2026-12-24T10:00:00Z",
    actorId: "admin-demo-1",
    actorName: "Admin",
    actorEmail: "admin@jadded.eg",
    action: "LISTING_APPROVED",
    entityType: "listing",
    entityId: "lst-demo-99",
    details: null,
    oldValue: '{"status":"PendingReview"}',
    newValue: '{"status":"Approved"}',
    reason: null,
  },
];

export const adminAuditApi = {
  listPaged: async (
    params: DataTableQueryParams,
    filters: AuditFilters
  ): Promise<PaginatedResponse<AdminAuditEntry>> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return applyClientSideQuery(DEMO_ENTRIES, { ...params, filters: [] });
    }
    return apiClient.get<PaginatedResponse<AdminAuditEntry>>(
      "/admin/audit/paged",
      { query: toAuditQuery(params, filters) }
    );
  },

  listActions: async (): Promise<string[]> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return [...new Set(DEMO_ENTRIES.map((entry) => entry.action))];
    }
    return apiClient.get<string[]>("/admin/audit/actions");
  },
};
