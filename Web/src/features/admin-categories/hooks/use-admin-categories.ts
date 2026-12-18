"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import type { DataTableQueryParams } from "@/lib/table/table-contract";
import { useI18n } from "@/hooks/use-i18n";
import { adminCategoriesApi } from "@/features/admin-categories/api/admin-categories-api";
import { adminCategoriesKeys } from "@/features/admin-categories/api/query-keys";
import type { CategoryFormPayload } from "@/features/admin-categories/types";

export function useAdminCategoriesPaged(params: DataTableQueryParams) {
  return useQuery({
    queryKey: adminCategoriesKeys.paged(params),
    queryFn: () => adminCategoriesApi.listCategoriesPaged(params),
    placeholderData: keepPreviousData,
  });
}

export function useAdminRootCategories() {
  return useQuery({
    queryKey: [...adminCategoriesKeys.all, "roots"] as const,
    queryFn: async () => {
      const res = await adminCategoriesApi.listCategoriesPaged({
        page: 1,
        pageSize: 100,
        filters: [{ field: "isParent", operator: "eq", value: "true" }],
      });
      return res.items;
    },
    staleTime: 60 * 1000,
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: (body: CategoryFormPayload) =>
      adminCategoriesApi.createCategory(body),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminCategoriesKeys.all });
      toast.success(t("toast.categoryCreated"));
    },
    onError: (error) => {
      toast.error(getUserFriendlyErrorMessage(error, lang));
    },
  });
}

export function useUpdateCategory() {
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: CategoryFormPayload }) =>
      adminCategoriesApi.updateCategory(id, body),
    meta: { skipGlobalErrorToast: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminCategoriesKeys.all });
      toast.success(t("toast.categoryUpdated"));
    },
    onError: (error) => {
      toast.error(getUserFriendlyErrorMessage(error, lang));
    },
  });
}

export function useToggleCategoryStatus() {
  const queryClient = useQueryClient();
  const { lang, t } = useI18n();

  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      adminCategoriesApi.toggleCategoryStatus(id, isActive),
    meta: { skipGlobalErrorToast: true },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: adminCategoriesKeys.all });
      toast.success(
        updated.isActive
          ? t("toast.categoryActivated")
          : t("toast.categoryDeactivated")
      );
    },
    onError: (error) => {
      toast.error(getUserFriendlyErrorMessage(error, lang));
    },
  });
}
