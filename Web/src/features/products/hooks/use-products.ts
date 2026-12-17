"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import type { DataTableQueryParams } from "@/lib/table/table-contract";
import {
  createProduct,
  deleteProduct,
  fetchProducts,
  fetchProductsPaged,
  updateProduct,
  type CreateProductInput,
  type UpdateProductInput,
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

export function useCreateProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateProductInput) => createProduct(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: productKeys.all });
      toast.success("Product created successfully.");
    },
  });
}

export function useUpdateProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateProductInput }) =>
      updateProduct(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: productKeys.all });
      toast.success("Product updated successfully.");
    },
  });
}

export function useDeleteProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteProduct(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: productKeys.all });
      toast.success("Product deleted.");
    },
  });
}
