import { env } from "@/config/env";
import { apiClient } from "@/lib/api/http-client";
import { DEMO_BORG_DISTRICTS } from "@/lib/demo/alexandria-districts";
import type {
  GeoGovernorate,
  JoinGeoWaitlistPayload,
  JoinGeoWaitlistResponse,
} from "@/features/geo/types";

const DEMO_GEO_CATALOG: GeoGovernorate[] = [
  {
    id: "gov-alex",
    nameAr: "الإسكندرية",
    nameEn: "Alexandria",
    slug: "alexandria",
    isActive: true,
    displayOrder: 1,
    districts: [
      ...DEMO_BORG_DISTRICTS,
      {
        id: "dist-smouha",
        nameAr: "سموحة",
        nameEn: "Smouha",
        slug: "smouha",
        isActive: true,
        displayOrder: 11,
      },
      {
        id: "dist-gleem",
        nameAr: "جليم",
        nameEn: "Gleem",
        slug: "gleem",
        isActive: true,
        displayOrder: 12,
      },
      {
        id: "dist-miami",
        nameAr: "ميامي",
        nameEn: "Miami",
        slug: "miami",
        isActive: true,
        displayOrder: 13,
      },
    ],
  },
  {
    id: "gov-cairo",
    nameAr: "القاهرة",
    nameEn: "Cairo",
    slug: "cairo",
    isActive: false,
    displayOrder: 2,
    districts: [
      {
        id: "dist-maadi",
        nameAr: "المعادي",
        nameEn: "Maadi",
        slug: "maadi",
        isActive: false,
        displayOrder: 1,
      },
      {
        id: "dist-new-cairo",
        nameAr: "القاهرة الجديدة",
        nameEn: "New Cairo",
        slug: "new-cairo",
        isActive: false,
        displayOrder: 2,
      },
    ],
  },
  {
    id: "gov-giza",
    nameAr: "الجيزة",
    nameEn: "Giza",
    slug: "giza",
    isActive: false,
    displayOrder: 3,
    districts: [
      {
        id: "dist-dokki",
        nameAr: "الدقي",
        nameEn: "Dokki",
        slug: "dokki",
        isActive: false,
        displayOrder: 1,
      },
      {
        id: "dist-sheikh-zayed",
        nameAr: "الشيخ زايد",
        nameEn: "Sheikh Zayed",
        slug: "sheikh-zayed",
        isActive: false,
        displayOrder: 2,
      },
    ],
  },
];

export const geoApi = {
  getGeoCatalog: async (): Promise<GeoGovernorate[]> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return DEMO_GEO_CATALOG;
    }
    return apiClient.get<GeoGovernorate[]>("/geo/catalog");
  },

  getActiveGeo: async (): Promise<GeoGovernorate[]> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return DEMO_GEO_CATALOG.filter((g) => g.isActive);
    }
    return apiClient.get<GeoGovernorate[]>("/geo/active");
  },

  joinGeoWaitlist: async (
    payload: JoinGeoWaitlistPayload
  ): Promise<JoinGeoWaitlistResponse> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return {
        id: "waitlist-demo-1",
        governorateId: payload.governorateId,
        districtId: payload.districtId ?? null,
        alreadyJoined: false,
      };
    }
    return apiClient.post<JoinGeoWaitlistResponse>("/geo/waitlist", payload);
  },
};
