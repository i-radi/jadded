import { env } from "@/config/env";
import { apiClient } from "@/lib/api/http-client";
import { DEMO_BORG_DISTRICTS } from "@/lib/demo/alexandria-districts";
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
  CreateDistrictPayload,
  DistrictFormPayload,
} from "@/features/admin-geo/types";
import { EGYPT_BOUNDS } from "@/features/admin-geo/schemas/district-schema";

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
    districtCount: 12,
    activeDistrictCount: 10,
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
    latitude: 29.9602,
    longitude: 31.2569,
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
    latitude: 30.0566,
    longitude: 31.3301,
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
    latitude: 30.0074,
    longitude: 31.4913,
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
    latitude: 30.0384,
    longitude: 31.2115,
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
    latitude: 30.0395,
    longitude: 30.9798,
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
    latitude: 31.2156,
    longitude: 29.9553,
    isActive: false,
    waitlistCount: 89,
    displayOrder: 11,
  },
  {
    id: "dist-gleem",
    governorateId: "gov-alex",
    nameAr: "جليم",
    nameEn: "Gleem",
    slug: "gleem",
    latitude: 31.2423,
    longitude: 29.9638,
    isActive: false,
    waitlistCount: 56,
    displayOrder: 12,
  },
  ...DEMO_BORG_DISTRICTS.map((district) => ({
    ...district,
    governorateId: "gov-alex",
    waitlistCount: 0,
  })),
];

function refreshDemoDistrictCounts(governorateId: string): void {
  const own = demoDistricts.filter((d) => d.governorateId === governorateId);
  demoGovernorates = demoGovernorates.map((g) =>
    g.id === governorateId
      ? {
          ...g,
          districtCount: own.length,
          activeDistrictCount: own.filter((d) => d.isActive).length,
        }
      : g
  );
}

/** Mirrors the API's create/update rules for demo mode. */
function assertDemoDistrictRules(
  payload: DistrictFormPayload,
  ownId?: string
): void {
  const { latitude, longitude } = EGYPT_BOUNDS;
  if (
    payload.latitude < latitude.min ||
    payload.latitude > latitude.max ||
    payload.longitude < longitude.min ||
    payload.longitude > longitude.max
  ) {
    throw new AppError({
      message: "Coordinates are outside Egypt.",
      code: "VALIDATION_ERROR",
      apiCode: "DISTRICT_COORDINATES_INVALID",
      status: 422,
    });
  }
  if (demoDistricts.some((d) => d.slug === payload.slug && d.id !== ownId)) {
    throw new AppError({
      message: "District slug already exists.",
      code: "CONFLICT",
      apiCode: "DISTRICT_SLUG_DUPLICATE",
      status: 409,
    });
  }
}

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

    return apiClient.get<PaginatedResponse<AdminGovernorate>>(
      "/admin/geo/governorates/paged",
      { query: serializeTableQueryParams(params) }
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
      refreshDemoDistrictCounts(updated.governorateId);
      return updated;
    }

    return apiClient.patch<AdminDistrict>(`/admin/geo/districts/${id}`, {
      isActive,
    });
  },

  createDistrict: async (
    payload: CreateDistrictPayload
  ): Promise<AdminDistrict> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      if (!demoGovernorates.some((g) => g.id === payload.governorateId)) {
        throw new AppError({
          message: "Governorate not found.",
          code: "NOT_FOUND",
          apiCode: "GOVERNORATE_NOT_FOUND",
          status: 404,
        });
      }
      assertDemoDistrictRules(payload);
      const created: AdminDistrict = {
        ...payload,
        id: `dist-${crypto.randomUUID().slice(0, 8)}`,
        waitlistCount: 0,
      };
      demoDistricts = [...demoDistricts, created];
      refreshDemoDistrictCounts(created.governorateId);
      return created;
    }

    return apiClient.post<AdminDistrict>("/admin/geo/districts", payload);
  },

  updateDistrict: async (
    id: string,
    payload: DistrictFormPayload
  ): Promise<AdminDistrict> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      const existing = demoDistricts.find((d) => d.id === id);
      if (!existing) {
        throw new AppError({
          message: "District not found.",
          code: "NOT_FOUND",
          apiCode: "DISTRICT_NOT_FOUND",
          status: 404,
        });
      }
      assertDemoDistrictRules(payload, id);
      const updated: AdminDistrict = { ...existing, ...payload };
      demoDistricts = demoDistricts.map((d) => (d.id === id ? updated : d));
      refreshDemoDistrictCounts(updated.governorateId);
      return updated;
    }

    return apiClient.put<AdminDistrict>(`/admin/geo/districts/${id}`, payload);
  },
};
