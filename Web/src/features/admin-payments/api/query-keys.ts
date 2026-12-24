import type { DataTableQueryParams } from "@/lib/table/table-contract";

export const adminPaymentsKeys = {
  all: ["admin-payments"] as const,
  proofs: () => [...adminPaymentsKeys.all, "proofs"] as const,
  proofsPaged: (params: DataTableQueryParams) =>
    [...adminPaymentsKeys.proofs(), params] as const,
  settings: () => [...adminPaymentsKeys.all, "settings"] as const,
};
