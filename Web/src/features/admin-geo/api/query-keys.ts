import type { DataTableQueryParams } from "@/lib/table/table-contract";

export const adminGeoKeys = {
  all: ["admin-geo"] as const,
  governoratesPaged: (params: DataTableQueryParams) =>
    [...adminGeoKeys.all, "governorates", "paged", params] as const,
  districts: (governorateId: string) =>
    [...adminGeoKeys.all, "governorates", governorateId, "districts"] as const,
};
