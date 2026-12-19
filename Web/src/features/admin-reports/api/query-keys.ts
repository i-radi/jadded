import type { DataTableQueryParams } from "@/lib/table/table-contract";

export const adminReportsKeys = {
  all: ["admin-reports"] as const,
  paged: (params: DataTableQueryParams) =>
    [...adminReportsKeys.all, "paged", params] as const,
};
