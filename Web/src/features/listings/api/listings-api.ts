import { env } from "@/config/env";
import { DEMO_BORG_DISTRICTS } from "@/lib/demo/alexandria-districts";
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
  UploadListingVideoResponse,
} from "@/features/listings/types";
import { AppError } from "@/lib/errors/app-error";
import {
  isPastExpiry,
  resolveDisplayStatus,
} from "@/features/listings/utils/seller-utils";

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
        allowsVideo: true,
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
      ...DEMO_BORG_DISTRICTS,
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

export async function uploadListingVideo(
  file: File,
  signal?: AbortSignal
): Promise<UploadListingVideoResponse> {
  if (env.NEXT_PUBLIC_DEMO_MODE) {
    return {
      videoId: crypto.randomUUID(),
      durationSeconds: 10,
      sizeBytes: file.size,
    };
  }
  const formData = new FormData();
  formData.append("file", file);
  return apiClient.post<UploadListingVideoResponse>(
    "/listings/media/video",
    formData,
    { timeoutMs: 180_000, signal }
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
  {
    id: "lst-demo-2",
    categoryId: "cat-fridges",
    districtId: "dist-gleem",
    governorateId: "gov-alex",
    title: "ثلاجة توشيبا نوفروست 355 لتر",
    description: "ثلاجة نظيفة بحالة جيدة، مدة الإعلان انتهت.",
    priceEgp: 9800,
    isNegotiable: true,
    hasDelivery: false,
    condition: "UsedGood",
    defectDescription: null,
    attributesJson: JSON.stringify({ brand: "Toshiba", capacityLiters: 355 }),
    status: "Expired",
    moderationNote: null,
    expiresAt: "2026-12-10T10:00:00Z",
    soldAt: null,
    photos: [],
    createdAt: "2026-11-10T10:00:00Z",
  },
  {
    id: "lst-demo-3",
    categoryId: "cat-fridges",
    districtId: "dist-smouha",
    governorateId: "gov-alex",
    title: "ديب فريزر كريازي 5 أدراج",
    description: "ديب فريزر يعمل بكفاءة، تم تحديده كمباع.",
    priceEgp: 7200,
    isNegotiable: false,
    hasDelivery: true,
    condition: "UsedGood",
    defectDescription: null,
    attributesJson: JSON.stringify({ brand: "Kiriazi" }),
    status: "Sold",
    moderationNote: null,
    expiresAt: "2027-01-05T10:00:00Z",
    soldAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    photos: [],
    createdAt: "2026-12-05T10:00:00Z",
  },
  {
    id: "lst-demo-4",
    categoryId: "cat-fridges",
    districtId: "dist-gleem",
    governorateId: "gov-alex",
    title: "ثلاجة شارب 385 لتر",
    description: "ثلاجة بحالة جيدة جدًا.",
    priceEgp: 11000,
    isNegotiable: true,
    hasDelivery: false,
    condition: "LikeNew",
    defectDescription: null,
    attributesJson: JSON.stringify({ brand: "Sharp", capacityLiters: 385 }),
    status: "Rejected",
    moderationNote: "الصور غير واضحة، برجاء إضافة صور حقيقية للمنتج.",
    rejectionSource: "moderation",
    expiresAt: null,
    soldAt: null,
    photos: [],
    createdAt: "2026-12-20T10:00:00Z",
  },
];

const DAY_MS = 24 * 60 * 60 * 1000;
const DEMO_MAX_LISTINGS = 5;
const DEMO_DURATION_DAYS = 30;

/** Mirrors the API rules (R7–R9) so demo mode shows the same actions. */
function withDemoSellerFlags(item: ListingDetail): ListingDetail {
  const now = Date.now();
  const status = resolveDisplayStatus(item);
  return {
    ...item,
    canRenew:
      status === "Expired" ||
      (status === "Approved" &&
        Boolean(item.expiresAt) &&
        Date.parse(item.expiresAt ?? "") - now <= 7 * DAY_MS),
    canReactivate:
      status === "Sold" &&
      Boolean(item.soldAt) &&
      now - Date.parse(item.soldAt ?? "") <= 7 * DAY_MS,
    canResubmit:
      status === "NeedsRevision" ||
      (status === "Rejected" && item.rejectionSource === "moderation"),
  };
}

const SLOT_STATUSES = [
  "PendingReview",
  "Approved",
  "NeedsRevision",
  "SuspendedByReports",
];

function countDemoActiveListings(): number {
  return demoMyListings.filter((item) =>
    SLOT_STATUSES.includes(
      resolveDisplayStatus(item)
    )
  ).length;
}

function demoConflict(apiCode: string): AppError {
  return new AppError({
    message: apiCode,
    code: "CONFLICT",
    apiCode,
    status: 409,
  });
}

/** Applies a seller action to a demo listing, enforcing its flag and a free slot. */
function applyDemoAction(
  id: string,
  flag: "canRenew" | "canReactivate" | "canResubmit",
  errorCode: string,
  patch: (item: ListingDetail) => Partial<ListingDetail>
): ListingDetail {
  const found = demoMyListings.find((item) => item.id === id);
  if (!found) throw new Error("Listing not found");
  if (!withDemoSellerFlags(found)[flag]) throw demoConflict(errorCode);

  const alreadyCounted = SLOT_STATUSES.includes(
    resolveDisplayStatus(found)
  );
  if (!alreadyCounted && countDemoActiveListings() >= DEMO_MAX_LISTINGS) {
    throw new AppError({
      message: "LISTING_QUOTA_EXCEEDED",
      code: "FORBIDDEN",
      apiCode: "LISTING_QUOTA_EXCEEDED",
      status: 403,
    });
  }

  const updated = { ...found, ...patch(found) };
  demoMyListings = demoMyListings.map((item) =>
    item.id === id ? updated : item
  );
  return withDemoSellerFlags(updated);
}

function demoNewExpiry(): string {
  return new Date(Date.now() + DEMO_DURATION_DAYS * DAY_MS).toISOString();
}

export const listingsApi = {
  getSellerQuota: async (): Promise<SellerQuotaStatus> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      const active = countDemoActiveListings();
      return {
        activeListingsCount: active,
        maxActiveListings: DEMO_MAX_LISTINGS,
        remainingSlots: Math.max(0, DEMO_MAX_LISTINGS - active),
        planCode: "free",
        listingDurationDays: DEMO_DURATION_DAYS,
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
        .map(withDemoSellerFlags)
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
          rejectionSource: item.rejectionSource,
          expiresAt: item.expiresAt,
          soldAt: item.soldAt,
          canRenew: item.canRenew,
          canReactivate: item.canReactivate,
          canResubmit: item.canResubmit,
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
      return withDemoSellerFlags(found);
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
      return applyDemoAction(
        id,
        "canResubmit",
        "LISTING_NOT_RESUBMITTABLE",
        () => ({
          status: "PendingReview",
          moderationNote: null,
          rejectionSource: null,
        })
      );
    }
    return apiClient.post<ListingDetail>(`/listings/${id}/resubmit`);
  },

  /** Extends an expired (or nearly expired) listing by the free duration. */
  renewListing: async (id: string): Promise<ListingDetail> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return applyDemoAction(id, "canRenew", "LISTING_NOT_RENEWABLE", () => ({
        status: "Approved",
        expiresAt: demoNewExpiry(),
      }));
    }
    return apiClient.post<ListingDetail>(
      `/listings/${encodeURIComponent(id)}/renew`
    );
  },

  /** Puts a recently sold listing back on sale. */
  reactivateListing: async (id: string): Promise<ListingDetail> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return applyDemoAction(
        id,
        "canReactivate",
        "LISTING_NOT_REACTIVATABLE",
        (item) => ({
          status: "Approved",
          soldAt: null,
          expiresAt: isPastExpiry(item.expiresAt)
            ? demoNewExpiry()
            : item.expiresAt,
        })
      );
    }
    return apiClient.post<ListingDetail>(
      `/listings/${encodeURIComponent(id)}/reactivate`
    );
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
