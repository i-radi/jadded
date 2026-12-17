"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchProducts } from "@/features/products/api/products-api";
import { productKeys } from "@/features/products/api/query-keys";
import type { ProductFilters } from "@/features/products/types";

export function useProducts(filters: ProductFilters) {
  return useQuery({
    queryKey: productKeys.list(filters),
    queryFn: () => fetchProducts(filters),
  });
}
