import type { DataTableQueryParams } from "@/lib/table/table-contract";
import type { ProductFilters } from "@/features/products/types";

export const productKeys = {
  all: ["products"] as const,
  lists: () => [...productKeys.all, "list"] as const,
  list: (filters: ProductFilters) => [...productKeys.lists(), filters] as const,
  paged: (params: DataTableQueryParams) =>
    [...productKeys.lists(), "paged", params] as const,
};
