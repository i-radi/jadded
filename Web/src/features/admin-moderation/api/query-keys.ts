import type { DataTableQueryParams } from "@/lib/table/table-contract";

export const adminModerationKeys = {
  all: ["admin-moderation"] as const,
  queuePaged: (params: DataTableQueryParams) =>
    [...adminModerationKeys.all, "queue", "paged", params] as const,
  listingsPaged: (params: DataTableQueryParams, status: string | null) =>
    [...adminModerationKeys.all, "listings", "paged", params, status] as const,
  listingDetail: (id: string) =>
    [...adminModerationKeys.all, "listings", "detail", id] as const,
  detail: (id: string) => [...adminModerationKeys.all, "detail", id] as const,
};
