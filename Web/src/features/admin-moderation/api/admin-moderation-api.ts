import { env } from "@/config/env";
import { apiClient } from "@/lib/api/http-client";
import {
  applyClientSideQuery,
  serializeTableQueryParams,
  type DataTableQueryParams,
} from "@/lib/table/table-contract";
import type { PaginatedResponse } from "@/types/common";
import type {
  AdminListing,
  AdminListingDetail,
  AdminListingStatus,
  ModerationActionBody,
  ModerationListingDetail,
  ModerationQueueItem,
} from "@/features/admin-moderation/types";

export function resolveModerationMediaUrl(url: string): string {
  if (url.startsWith("/api/") && !url.startsWith("/api/proxy/")) {
    return `/api/proxy/${url.slice("/api/".length)}`;
  }
  return url;
}

let demoQueue: ModerationQueueItem[] = [
  {
    id: "mod-demo-1",
    title: "غسالة إل جي أوتوماتيك 8 كيلو",
    priceEgp: 11500,
    condition: "UsedGood",
    status: "PendingReview",
    categoryNameAr: "غسالات",
    categoryNameEn: "Washing Machines",
    districtNameAr: "سموحة",
    districtNameEn: "Smouha",
    sellerId: "seller-demo-1",
    sellerName: "أحمد محمود",
    sellerIsVerifiedMerchant: false,
    coverPhotoUrl: null,
    moderationNote: null,
    createdAt: "2026-12-18T09:00:00Z",
    reviewEnteredAt: "2026-12-18T09:00:00Z",
  },
  {
    id: "mod-demo-2",
    title: "تكييف كاريير 2.25 حصان بارد ساخن",
    priceEgp: 16000,
    condition: "NeedsMaintenance",
    status: "PendingReview",
    categoryNameAr: "تكييفات",
    categoryNameEn: "Air Conditioners",
    districtNameAr: "جليم",
    districtNameEn: "Gleem",
    sellerId: "seller-demo-2",
    sellerName: "معرض الإسكندرية للأجهزة",
    sellerIsVerifiedMerchant: true,
    coverPhotoUrl: null,
    moderationNote: null,
    createdAt: "2026-12-18T11:30:00Z",
    reviewEnteredAt: "2026-12-18T11:30:00Z",
  },
];

let demoListings: AdminListing[] = [
  {
    id: "lst-demo-99",
    title: "غسالة أطباق بيكو مستعملة",
    priceEgp: 7500,
    status: "SuspendedByReports",
    sellerId: "seller-demo-99",
    sellerName: "كريم حسن",
    sellerEmail: "karim@jadded.eg",
    coverPhotoUrl: null,
    openReportsCount: 3,
    approvedAt: "2026-12-15T09:00:00Z",
    expiresAt: "2027-01-14T09:00:00Z",
    createdAt: "2026-12-14T09:00:00Z",
  },
];

function demoListingDetail(id: string): AdminListingDetail {
  const item = demoListings.find((listing) => listing.id === id);
  return {
    id,
    title: item?.title ?? "Demo Listing",
    description: "جهاز بحالة جيدة، متاح للمعاينة في سموحة.",
    priceEgp: item?.priceEgp ?? 7500,
    isNegotiable: true,
    hasDelivery: false,
    condition: "UsedGood",
    attributesJson: "{}",
    status: item?.status ?? "Approved",
    photos: [],
    categoryNameAr: "غسالات أطباق",
    categoryNameEn: "Dishwashers",
    governorateNameAr: "الإسكندرية",
    governorateNameEn: "Alexandria",
    districtNameAr: "سموحة",
    districtNameEn: "Smouha",
    sellerId: item?.sellerId ?? "seller-demo-99",
    sellerName: item?.sellerName ?? "كريم حسن",
    sellerEmail: item?.sellerEmail ?? "karim@jadded.eg",
    createdAt: item?.createdAt ?? "2026-12-14T09:00:00Z",
    approvedAt: item?.approvedAt ?? null,
    firstPublishedAt: item?.approvedAt ?? null,
    expiresAt: item?.expiresAt ?? null,
    isDeleted: false,
    viewCount: 42,
    phoneClickCount: 3,
    whatsAppClickCount: 5,
    reports: [],
    history: [],
  };
}

export const adminModerationApi = {
  /** `status` is its own query parameter here, not a table filter. */
  listListingsPaged: async (
    params: DataTableQueryParams,
    status: AdminListingStatus | null = null
  ): Promise<PaginatedResponse<AdminListing>> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      const items = status
        ? demoListings.filter((item) => item.status === status)
        : demoListings;
      return applyClientSideQuery(items, params, [
        "id",
        "title",
        "sellerEmail",
      ]);
    }

    return apiClient.get<PaginatedResponse<AdminListing>>(
      "/admin/listings/paged",
      {
        query: {
          ...serializeTableQueryParams(params),
          status: status ?? undefined,
        },
      }
    );
  },

  getListingDetail: async (id: string): Promise<AdminListingDetail> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) return demoListingDetail(id);
    return apiClient.get<AdminListingDetail>(`/admin/listings/${id}`);
  },

  takedownListing: async (id: string, reason: string): Promise<void> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoListings = demoListings.filter((item) => item.id !== id);
      return;
    }

    await apiClient.post<void>(`/admin/listings/${id}/takedown`, { reason });
  },

  removeListingVideo: async (id: string, reason: string): Promise<void> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) return;
    await apiClient.delete<void>(`/admin/listings/${id}/video`, {
      body: { reason },
    });
  },

  listModerationQueuePaged: async (
    params: DataTableQueryParams
  ): Promise<PaginatedResponse<ModerationQueueItem>> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return applyClientSideQuery(demoQueue, params, [
        "title",
        "sellerName",
        "categoryNameAr",
        "categoryNameEn",
        "districtNameAr",
        "districtNameEn",
      ]);
    }

    return apiClient.get<PaginatedResponse<ModerationQueueItem>>(
      "/admin/listings/moderation/paged",
      { query: serializeTableQueryParams(params) }
    );
  },

  getManagedListingDetail: async (
    id: string
  ): Promise<ModerationListingDetail> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      const item = demoQueue.find((q) => q.id === id);
      return {
        id,
        categoryId: "cat-demo",
        districtId: "dist-smouha",
        governorateId: "gov-alex",
        title: item?.title ?? "Demo Listing",
        description:
          "جهاز بحالة ممتازة، متاح للمعاينة في سموحة يومياً بعد الساعة 5 مساءً.",
        priceEgp: item?.priceEgp ?? 10000,
        isNegotiable: true,
        hasDelivery: false,
        condition: item?.condition ?? "UsedGood",
        defectDescription:
          item?.condition === "NeedsMaintenance"
            ? "يحتاج شحن فريون وتنظيف الوحدة الخارجية."
            : null,
        attributesJson: JSON.stringify({ brand: "LG", warranty: "None" }),
        status: item?.status ?? "PendingReview",
        moderationNote: item?.moderationNote ?? null,
        photos: [],
        createdAt: item?.createdAt ?? new Date().toISOString(),
      };
    }

    return apiClient.get<ModerationListingDetail>(`/listings/${id}/manage`);
  },

  approveListing: async (
    id: string,
    body?: ModerationActionBody
  ): Promise<void> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoQueue = demoQueue.filter((q) => q.id !== id);
      return;
    }

    await apiClient.post<void>(
      `/admin/listings/moderation/${id}/approve`,
      body ?? {}
    );
  },

  requestListingRevision: async (
    id: string,
    body: { note: string }
  ): Promise<void> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoQueue = demoQueue.filter((q) => q.id !== id);
      return;
    }

    await apiClient.post<void>(
      `/admin/listings/moderation/${id}/needs-revision`,
      body
    );
  },

  rejectListing: async (
    id: string,
    body: { note: string }
  ): Promise<void> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoQueue = demoQueue.filter((q) => q.id !== id);
      return;
    }

    await apiClient.post<void>(
      `/admin/listings/moderation/${id}/reject`,
      body
    );
  },
};
