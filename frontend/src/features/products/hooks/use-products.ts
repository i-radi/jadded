"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { DataTableQueryParams } from "@/lib/table/table-contract";
import {
  fetchProducts,
  fetchProductsPaged,
} from "@/features/products/api/products-api";
import { productKeys } from "@/features/products/api/query-keys";
import type { ProductFilters } from "@/features/products/types";

export function useProducts(filters: ProductFilters) {
  return useQuery({
    queryKey: productKeys.list(filters),
    queryFn: () => fetchProducts(filters),
  });
}

export function useProductsPaged(params: DataTableQueryParams, enabled = true) {
  return useQuery({
    queryKey: productKeys.paged(params),
    queryFn: () => fetchProductsPaged(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}
