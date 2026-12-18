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
  AdminDistrict,
  AdminGovernorate,
} from "@/features/admin-geo/types";

let demoGovernorates: AdminGovernorate[] = [
  {
    id: "gov-cairo",
    nameAr: "القاهرة",
    nameEn: "Cairo",
    slug: "cairo",
    isActive: true,
    districtCount: 3,
    activeDistrictCount: 3,
    waitlistCount: 12,
    displayOrder: 1,
  },
  {
    id: "gov-giza",
    nameAr: "الجيزة",
    nameEn: "Giza",
    slug: "giza",
    isActive: true,
    districtCount: 2,
    activeDistrictCount: 2,
    waitlistCount: 8,
    displayOrder: 2,
  },
  {
    id: "gov-alex",
    nameAr: "الإسكندرية",
    nameEn: "Alexandria",
    slug: "alexandria",
    isActive: false,
    districtCount: 2,
    activeDistrictCount: 0,
    waitlistCount: 145,
    displayOrder: 3,
  },
];

let demoDistricts: AdminDistrict[] = [
  {
    id: "dist-maadi",
    governorateId: "gov-cairo",
    nameAr: "المعادي",
    nameEn: "Maadi",
    slug: "maadi",
    isActive: true,
    waitlistCount: 4,
    displayOrder: 1,
  },
  {
    id: "dist-nasr-city",
    governorateId: "gov-cairo",
    nameAr: "مدينة نصر",
    nameEn: "Nasr City",
    slug: "nasr-city",
    isActive: true,
    waitlistCount: 5,
    displayOrder: 2,
  },
  {
    id: "dist-new-cairo",
    governorateId: "gov-cairo",
    nameAr: "القاهرة الجديدة",
    nameEn: "New Cairo",
    slug: "new-cairo",
    isActive: true,
    waitlistCount: 3,
    displayOrder: 3,
  },
  {
    id: "dist-dokki",
    governorateId: "gov-giza",
    nameAr: "الدقي",
    nameEn: "Dokki",
    slug: "dokki",
    isActive: true,
    waitlistCount: 4,
    displayOrder: 1,
  },
  {
    id: "dist-sheikh-zayed",
    governorateId: "gov-giza",
    nameAr: "الشيخ زايد",
    nameEn: "Sheikh Zayed",
    slug: "sheikh-zayed",
    isActive: true,
    waitlistCount: 4,
    displayOrder: 2,
  },
  {
    id: "dist-smouha",
    governorateId: "gov-alex",
    nameAr: "سموحة",
    nameEn: "Smouha",
    slug: "smouha",
    isActive: false,
    waitlistCount: 89,
    displayOrder: 1,
  },
  {
    id: "dist-gleem",
    governorateId: "gov-alex",
    nameAr: "جليم",
    nameEn: "Gleem",
    slug: "gleem",
    isActive: false,
    waitlistCount: 56,
    displayOrder: 2,
  },
];

export const adminGeoApi = {
  listGovernoratesPaged: async (
    params: DataTableQueryParams
  ): Promise<PaginatedResponse<AdminGovernorate>> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return applyClientSideQuery(demoGovernorates, params, [
        "nameAr",
        "nameEn",
        "slug",
      ]);
    }

    const qs = serializeTableQueryParams(params);
    return apiClient.get<PaginatedResponse<AdminGovernorate>>(
      `/admin/geo/governorates/paged?${qs}`
    );
  },

  listDistricts: async (governorateId: string): Promise<AdminDistrict[]> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return demoDistricts
        .filter((d) => d.governorateId === governorateId)
        .sort((a, b) => a.displayOrder - b.displayOrder);
    }

    return apiClient.get<AdminDistrict[]>(
      `/admin/geo/governorates/${governorateId}/districts`
    );
  },

  toggleGovernorate: async (
    id: string,
    isActive: boolean
  ): Promise<AdminGovernorate> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      if (!isActive) {
        const activeCount = demoGovernorates.filter((g) => g.isActive).length;
        const target = demoGovernorates.find((g) => g.id === id);
        if (target?.isActive && activeCount <= 1) {
          throw new AppError({
            message: "Cannot deactivate the last active governorate.",
            code: "CONFLICT",
            apiCode: "LAST_ACTIVE_GOVERNORATE_PROTECTED",
            status: 409,
          });
        }
      }
      demoGovernorates = demoGovernorates.map((g) =>
        g.id === id ? { ...g, isActive } : g
      );
      const updated = demoGovernorates.find((g) => g.id === id);
      if (!updated) {
        throw new AppError({
          message: "Governorate not found.",
          code: "NOT_FOUND",
          apiCode: "GOVERNORATE_NOT_FOUND",
          status: 404,
        });
      }
      return updated;
    }

    return apiClient.patch<AdminGovernorate>(`/admin/geo/governorates/${id}`, {
      isActive,
    });
  },

  toggleDistrict: async (
    id: string,
    isActive: boolean
  ): Promise<AdminDistrict> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoDistricts = demoDistricts.map((d) =>
        d.id === id ? { ...d, isActive } : d
      );
      const updated = demoDistricts.find((d) => d.id === id);
      if (!updated) {
        throw new AppError({
          message: "District not found.",
          code: "NOT_FOUND",
          apiCode: "DISTRICT_NOT_FOUND",
          status: 404,
        });
      }
      const activeDistrictCount = demoDistricts.filter(
        (d) => d.governorateId === updated.governorateId && d.isActive
      ).length;
      demoGovernorates = demoGovernorates.map((g) =>
        g.id === updated.governorateId ? { ...g, activeDistrictCount } : g
      );
      return updated;
    }

    return apiClient.patch<AdminDistrict>(`/admin/geo/districts/${id}`, {
      isActive,
    });
  },
};
