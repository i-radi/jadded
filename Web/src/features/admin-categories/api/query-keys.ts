import type { DataTableQueryParams } from "@/lib/table/table-contract";

export const adminCategoriesKeys = {
  all: ["admin-categories"] as const,
  paged: (params: DataTableQueryParams) =>
    [...adminCategoriesKeys.all, "paged", params] as const,
};
