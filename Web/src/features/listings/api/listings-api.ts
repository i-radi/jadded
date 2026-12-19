import { env } from "@/config/env";
import { apiClient } from "@/lib/api/http-client";
import type {
  CategoryOption,
  CreateListingPayload,
  GeoOption,
  ListingDetail,
  SellerQuotaStatus,
  UploadListingMediaResponse,
} from "@/features/listings/types";

const DEMO_CATEGORIES: CategoryOption[] = [
  {
    id: "cat-appliances",
    parentId: null,
    nameAr: "أجهزة كهربائية",
    nameEn: "Home Appliances",
    slug: "home-appliances",
    attributeSchemaJson: JSON.stringify({ fields: [] }),
    minAllowedPriceEgp: 500,
    subcategories: [
      {
        id: "cat-fridges",
        parentId: "cat-appliances",
        nameAr: "ثلاجات",
        nameEn: "Refrigerators",
        slug: "refrigerators",
        attributeSchemaJson: JSON.stringify({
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
            {
              key: "noFrost",
              labelAr: "نوفروست",
              labelEn: "No Frost",
              type: "boolean",
              required: false,
            },
          ],
        }),
        minAllowedPriceEgp: 2000,
      },
    ],
  },
];

const DEMO_ACTIVE_GEO: GeoOption[] = [
  {
    id: "gov-alex",
    nameAr: "الإسكندرية",
    nameEn: "Alexandria",
    slug: "alexandria",
    isActive: true,
    districts: [
      {
        id: "dist-smouha",
        nameAr: "سموحة",
        nameEn: "Smouha",
        slug: "smouha",
        isActive: true,
      },
      {
        id: "dist-gleem",
        nameAr: "جليم",
        nameEn: "Gleem",
        slug: "gleem",
        isActive: true,
      },
    ],
  },
];

export function resolveListingMediaUrl(url: string): string {
  if (url.startsWith("/api/") && !url.startsWith("/api/proxy/")) {
    return `/api/proxy/${url.slice("/api/".length)}`;
  }
  return url;
}

export async function uploadListingMedia(
  files: File[]
): Promise<UploadListingMediaResponse> {
  if (env.NEXT_PUBLIC_DEMO_MODE) {
    return {
      files: files.map((file) => ({
        storageKey: `demo/${crypto.randomUUID()}-${file.name}`,
        url: URL.createObjectURL(file),
        contentType: file.type || "image/jpeg",
        sizeBytes: file.size,
      })),
    };
  }

  const formData = new FormData();
  for (const file of files) {
    formData.append("files", file);
  }

  return apiClient.post<UploadListingMediaResponse>(
    "/listings/media",
    formData,
    { timeoutMs: 30_000 }
  );
}

export const listingsApi = {
  getSellerQuota: async (): Promise<SellerQuotaStatus> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return {
        activeListingsCount: 1,
        maxActiveListings: 5,
        remainingSlots: 4,
        planCode: "FREE",
        listingDurationDays: 30,
      };
    }
    return apiClient.get<SellerQuotaStatus>("/listings/quota");
  },

  getCategoriesTree: async (): Promise<CategoryOption[]> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return DEMO_CATEGORIES;
    }
    return apiClient.get<CategoryOption[]>("/categories");
  },

  getActiveGeo: async (): Promise<GeoOption[]> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return DEMO_ACTIVE_GEO;
    }
    return apiClient.get<GeoOption[]>("/geo/active");
  },

  createListing: async (
    payload: CreateListingPayload,
    idempotencyKey?: string
  ): Promise<ListingDetail> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return {
        id: `lst-${crypto.randomUUID().slice(0, 8)}`,
        categoryId: payload.categoryId,
        districtId: payload.districtId,
        governorateId: "gov-alex",
        title: payload.title,
        description: payload.description,
        priceEgp: payload.priceEgp,
        isNegotiable: payload.isNegotiable,
        hasDelivery: payload.hasDelivery,
        condition: payload.condition,
        defectDescription: payload.defectDescription ?? null,
        attributesJson: payload.attributesJson,
        status: "PendingReview",
        moderationNote: null,
        photos: payload.photos,
        createdAt: new Date().toISOString(),
      };
    }

    return apiClient.post<ListingDetail>("/listings", payload, {
      headers: idempotencyKey
        ? { "X-Idempotency-Key": idempotencyKey }
        : undefined,
    });
  },
};
