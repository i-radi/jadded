import { env } from "@/config/env";
import { apiClient } from "@/lib/api/http-client";
import type { PaginatedResponse } from "@/types/common";
import type {
  BoostListingResponse,
  CategoryOption,
  CreateListingPayload,
  CreateListingReportPayload,
  CreateListingReportResponse,
  GeoOption,
  ListingDetail,
  ListingStatus,
  SellerListingSummary,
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

let demoMyListings: ListingDetail[] = [
  {
    id: "lst-demo-1",
    categoryId: "cat-fridges",
    districtId: "dist-smouha",
    governorateId: "gov-alex",
    title: "ثلاجة سامسونج ديجيتال 450 لتر",
    description: "ثلاجة بحالة ممتازة استخدام سنتين، تعمل بكفاءة عالية.",
    priceEgp: 14500,
    isNegotiable: true,
    hasDelivery: false,
    condition: "LikeNew",
    defectDescription: null,
    attributesJson: JSON.stringify({ brand: "Samsung", capacityLiters: 450 }),
    status: "Approved",
    moderationNote: null,
    expiresAt: "2027-01-18T10:00:00Z",
    soldAt: null,
    photos: [],
    createdAt: "2026-12-18T10:00:00Z",
  },
];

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

  listMyListings: async (params?: {
    page?: number;
    pageSize?: number;
    status?: ListingStatus;
    search?: string;
  }): Promise<PaginatedResponse<SellerListingSummary>> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      const page = params?.page ?? 1;
      const pageSize = params?.pageSize ?? 12;
      const filtered = demoMyListings
        .filter((item) => !params?.status || item.status === params.status)
        .filter(
          (item) =>
            !params?.search ||
            item.title.toLowerCase().includes(params.search.toLowerCase())
        )
        .map<SellerListingSummary>((item) => ({
          id: item.id,
          title: item.title,
          priceEgp: item.priceEgp,
          condition: item.condition,
          status: item.status,
          categoryNameAr: "ثلاجات",
          categoryNameEn: "Refrigerators",
          districtNameAr: "سموحة",
          districtNameEn: "Smouha",
          coverPhotoUrl: item.photos[0]?.url ?? null,
          moderationNote: item.moderationNote,
          expiresAt: item.expiresAt,
          soldAt: item.soldAt,
          createdAt: item.createdAt,
        }));

      const totalCount = filtered.length;
      const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
      const start = (page - 1) * pageSize;
      return {
        items: filtered.slice(start, start + pageSize),
        page,
        pageSize,
        totalCount,
        totalPages,
      };
    }

    return apiClient.get<PaginatedResponse<SellerListingSummary>>(
      "/listings/mine",
      {
        query: {
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? 12,
          status: params?.status,
          search: params?.search,
        },
      }
    );
  },

  getManagedListing: async (id: string): Promise<ListingDetail> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      const found = demoMyListings.find((item) => item.id === id);
      if (!found) throw new Error("Listing not found");
      return found;
    }
    return apiClient.get<ListingDetail>(`/listings/${id}/manage`);
  },

  updateListing: async (
    id: string,
    payload: CreateListingPayload
  ): Promise<ListingDetail> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoMyListings = demoMyListings.map((item) =>
        item.id === id ? { ...item, ...payload } : item
      );
      const updated = demoMyListings.find((item) => item.id === id);
      if (!updated) throw new Error("Listing not found");
      return updated;
    }
    return apiClient.put<ListingDetail>(`/listings/${id}`, payload);
  },

  markListingSold: async (id: string): Promise<ListingDetail> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoMyListings = demoMyListings.map((item) =>
        item.id === id
          ? { ...item, status: "Sold", soldAt: new Date().toISOString() }
          : item
      );
      const updated = demoMyListings.find((item) => item.id === id);
      if (!updated) throw new Error("Listing not found");
      return updated;
    }
    return apiClient.post<ListingDetail>(`/listings/${id}/mark-sold`);
  },

  resubmitListing: async (id: string): Promise<ListingDetail> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoMyListings = demoMyListings.map((item) =>
        item.id === id
          ? { ...item, status: "PendingReview", moderationNote: null }
          : item
      );
      const updated = demoMyListings.find((item) => item.id === id);
      if (!updated) throw new Error("Listing not found");
      return updated;
    }
    return apiClient.post<ListingDetail>(`/listings/${id}/resubmit`);
  },

  /** Features an Approved listing for 7 days using one plan boost. */
  boostListing: async (id: string): Promise<BoostListingResponse> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return {
        listingId: id,
        isFeatured: true,
        featuredUntil: new Date(
          Date.now() + 7 * 24 * 60 * 60 * 1000
        ).toISOString(),
        boostsRemaining: 0,
      };
    }
    return apiClient.post<BoostListingResponse>(
      `/listings/${encodeURIComponent(id)}/boost`
    );
  },

  deleteListing: async (id: string): Promise<void> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoMyListings = demoMyListings.filter((item) => item.id !== id);
      return;
    }
    await apiClient.delete<void>(`/listings/${id}`);
  },

  reportListing: async (
    listingId: string,
    payload: CreateListingReportPayload
  ): Promise<CreateListingReportResponse> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return {
        id: `rep-${crypto.randomUUID().slice(0, 8)}`,
        listingId,
        status: "Open",
        autoHidden: false,
        openReportsCount: 1,
      };
    }
    return apiClient.post<CreateListingReportResponse>(
      `/listings/${listingId}/reports`,
      payload
    );
  },
};
