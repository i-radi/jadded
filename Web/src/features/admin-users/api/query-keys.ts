import type { DataTableQueryParams } from "@/lib/table/table-contract";

export const adminUsersKeys = {
  all: ["admin-users"] as const,
  paged: (params: DataTableQueryParams) =>
    [...adminUsersKeys.all, "paged", params] as const,
};
