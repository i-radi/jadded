import { env } from "@/config/env";
import { apiClient } from "@/lib/api/http-client";
import { AppError } from "@/lib/errors/app-error";
import {
  applyClientSideQuery,
  serializeTableQueryParams,
  type DataTableQueryParams,
} from "@/lib/table/table-contract";
import type { PaginatedResponse } from "@/types/common";
import type {
  AdminCategory,
  CategoryFormPayload,
} from "@/features/admin-categories/types";

let demoCategories: AdminCategory[] = [
  {
    id: "cat-appliances",
    parentId: null,
    parentNameAr: null,
    parentNameEn: null,
    isParent: true,
    nameAr: "أجهزة كهربائية",
    nameEn: "Home Appliances",
    slug: "home-appliances",
    icon: "refrigerator",
    attributeSchemaJson: JSON.stringify({ fields: [] }, null, 2),
    minAllowedPriceEgp: 500,
    autoApproveMaxPriceEgp: 15000,
    forceAdminReview: false,
    isActive: true,
    displayOrder: 1,
    childCount: 1,
  },
  {
    id: "cat-fridges",
    parentId: "cat-appliances",
    parentNameAr: "أجهزة كهربائية",
    parentNameEn: "Home Appliances",
    isParent: false,
    nameAr: "ثلاجات",
    nameEn: "Refrigerators",
    slug: "refrigerators",
    icon: "snowflake",
    attributeSchemaJson: JSON.stringify(
      {
        fields: [
          {
            key: "brand",
            labelAr: "الماركة",
            labelEn: "Brand",
            type: "text",
            required: true,
          },
          {
            key: "capacityLiters",
            labelAr: "السعة (لتر)",
            labelEn: "Capacity (L)",
            type: "number",
            required: false,
          },
        ],
      },
      null,
      2
    ),
    minAllowedPriceEgp: 2000,
    autoApproveMaxPriceEgp: 0,
    forceAdminReview: true,
    isActive: true,
    displayOrder: 1,
    childCount: 0,
  },
  {
    id: "cat-furniture",
    parentId: null,
    parentNameAr: null,
    parentNameEn: null,
    isParent: true,
    nameAr: "أثاث ومفروشات",
    nameEn: "Furniture",
    slug: "furniture",
    icon: "sofa",
    attributeSchemaJson: JSON.stringify({ fields: [] }, null, 2),
    minAllowedPriceEgp: 300,
    autoApproveMaxPriceEgp: 10000,
    forceAdminReview: false,
    isActive: true,
    displayOrder: 2,
    childCount: 0,
  },
];

export const adminCategoriesApi = {
  listCategoriesPaged: async (
    params: DataTableQueryParams
  ): Promise<PaginatedResponse<AdminCategory>> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return applyClientSideQuery(demoCategories, params, [
        "nameAr",
        "nameEn",
        "slug",
      ]);
    }

    return apiClient.get<PaginatedResponse<AdminCategory>>(
      "/admin/categories/paged",
      { query: serializeTableQueryParams(params) }
    );
  },

  createCategory: async (body: CategoryFormPayload): Promise<AdminCategory> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      if (demoCategories.some((c) => c.slug === body.slug)) {
        throw new AppError({
          message: "Slug already exists.",
          code: "CONFLICT",
          apiCode: "CATEGORY_SLUG_DUPLICATE",
          status: 409,
        });
      }
      const parent = body.parentId
        ? demoCategories.find((c) => c.id === body.parentId)
        : null;
      if (parent && parent.parentId !== null) {
        throw new AppError({
          message: "Max 2 category levels.",
          code: "BAD_REQUEST",
          apiCode: "CATEGORY_DEPTH_EXCEEDED",
          status: 400,
        });
      }
      const created: AdminCategory = {
        id: `cat-${crypto.randomUUID().slice(0, 8)}`,
        parentId: body.parentId ?? null,
        parentNameAr: parent?.nameAr ?? null,
        parentNameEn: parent?.nameEn ?? null,
        isParent: !body.parentId,
        nameAr: body.nameAr,
        nameEn: body.nameEn,
        slug: body.slug,
        icon: body.icon ?? null,
        attributeSchemaJson: body.attributeSchemaJson,
        minAllowedPriceEgp: body.minAllowedPriceEgp,
        autoApproveMaxPriceEgp: body.autoApproveMaxPriceEgp,
        forceAdminReview: body.forceAdminReview,
        allowsVideo: body.allowsVideo,
        isActive: body.isActive ?? true,
        displayOrder: body.displayOrder,
        childCount: 0,
      };
      demoCategories = [...demoCategories, created];
      return created;
    }

    return apiClient.post<AdminCategory>("/admin/categories", body);
  },

  updateCategory: async (
    id: string,
    body: CategoryFormPayload
  ): Promise<AdminCategory> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      const existing = demoCategories.find((c) => c.id === id);
      if (!existing) {
        throw new AppError({
          message: "Category not found.",
          code: "NOT_FOUND",
          apiCode: "CATEGORY_NOT_FOUND",
          status: 404,
        });
      }
      const parent = body.parentId
        ? demoCategories.find((c) => c.id === body.parentId)
        : null;
      const updated: AdminCategory = {
        ...existing,
        parentId: body.parentId ?? null,
        parentNameAr: parent?.nameAr ?? null,
        parentNameEn: parent?.nameEn ?? null,
        isParent: !body.parentId,
        nameAr: body.nameAr,
        nameEn: body.nameEn,
        slug: body.slug,
        icon: body.icon ?? null,
        attributeSchemaJson: body.attributeSchemaJson,
        minAllowedPriceEgp: body.minAllowedPriceEgp,
        autoApproveMaxPriceEgp: body.autoApproveMaxPriceEgp,
        forceAdminReview: body.forceAdminReview,
        allowsVideo: body.allowsVideo,
        isActive: body.isActive ?? existing.isActive,
        displayOrder: body.displayOrder,
      };
      demoCategories = demoCategories.map((c) => (c.id === id ? updated : c));
      return updated;
    }

    return apiClient.put<AdminCategory>(`/admin/categories/${id}`, body);
  },

  toggleCategoryStatus: async (
    id: string,
    isActive: boolean
  ): Promise<AdminCategory> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      if (!isActive) {
        const hasActiveChild = demoCategories.some(
          (c) => c.parentId === id && c.isActive
        );
        if (hasActiveChild) {
          throw new AppError({
            message: "Category has active children.",
            code: "CONFLICT",
            apiCode: "CATEGORY_HAS_ACTIVE_CHILDREN",
            status: 409,
          });
        }
      }
      demoCategories = demoCategories.map((c) =>
        c.id === id ? { ...c, isActive } : c
      );
      const updated = demoCategories.find((c) => c.id === id);
      if (!updated) {
        throw new AppError({
          message: "Category not found.",
          code: "NOT_FOUND",
          apiCode: "CATEGORY_NOT_FOUND",
          status: 404,
        });
      }
      return updated;
    }

    return apiClient.patch<AdminCategory>(`/admin/categories/${id}/status`, {
      isActive,
    });
  },
};
