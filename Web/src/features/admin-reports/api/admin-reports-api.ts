import { env } from "@/config/env";
import { apiClient } from "@/lib/api/http-client";
import {
  applyClientSideQuery,
  serializeTableQueryParams,
  type DataTableQueryParams,
} from "@/lib/table/table-contract";
import type { PaginatedResponse } from "@/types/common";
import type {
  AdminReportSummary,
  ResolveReportsBody,
  ResolveReportsResponse,
} from "@/features/admin-reports/types";

let demoReports: AdminReportSummary[] = [
  {
    id: "rep-demo-1",
    listingId: "lst-demo-99",
    listingTitle: "غسالة أطباق بيكو مستعملة",
    listingStatus: "SuspendedByReports",
    sellerId: "seller-demo-99",
    sellerName: "كريم حسن",
    reporterId: "buyer-demo-1",
    reporterName: "سارة علي",
    reason: "DisguisedMerchant",
    details: "البائع يبيع عدة أجهزة جديدة يومياً باسم فرد.",
    status: "Open",
    openReportsCount: 3,
    resolutionNote: null,
    createdAt: "2026-12-19T08:15:00Z",
  },
];

export const adminReportsApi = {
  listReportsPaged: async (
    params: DataTableQueryParams
  ): Promise<PaginatedResponse<AdminReportSummary>> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return applyClientSideQuery(demoReports, params, [
        "listingTitle",
        "sellerName",
        "reporterName",
        "details",
      ]);
    }

    return apiClient.get<PaginatedResponse<AdminReportSummary>>(
      "/admin/reports/paged",
      { query: serializeTableQueryParams(params) }
    );
  },

  upholdListingReports: async (
    listingId: string,
    body: { note: string }
  ): Promise<ResolveReportsResponse> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      let resolvedCount = 0;
      demoReports = demoReports.map((r) => {
        if (r.listingId === listingId && r.status === "Open") {
          resolvedCount += 1;
          return {
            ...r,
            status: "Upheld",
            listingStatus: "Rejected",
            openReportsCount: 0,
            resolutionNote: body.note,
          };
        }
        return r;
      });
      return { listingId, resolvedCount, listingStatus: "Rejected" };
    }

    return apiClient.post<ResolveReportsResponse>(
      `/admin/reports/listings/${listingId}/uphold`,
      body
    );
  },

  dismissListingReports: async (
    listingId: string,
    body?: ResolveReportsBody
  ): Promise<ResolveReportsResponse> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      let resolvedCount = 0;
      demoReports = demoReports.map((r) => {
        if (r.listingId === listingId && r.status === "Open") {
          resolvedCount += 1;
          return {
            ...r,
            status: "Dismissed",
            listingStatus: "Approved",
            openReportsCount: 0,
            resolutionNote: body?.note ?? null,
          };
        }
        return r;
      });
      return { listingId, resolvedCount, listingStatus: "Approved" };
    }

    return apiClient.post<ResolveReportsResponse>(
      `/admin/reports/listings/${listingId}/dismiss`,
      body ?? {}
    );
  },

  takedownListing: async (listingId: string, reason: string): Promise<void> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      demoReports = demoReports.map((r) =>
        r.listingId === listingId
          ? {
              ...r,
              status: r.status === "Open" ? "Upheld" : r.status,
              listingStatus: "Rejected",
              openReportsCount: 0,
              resolutionNote: reason,
            }
          : r
      );
      return;
    }

    await apiClient.post<void>(`/admin/listings/${listingId}/takedown`, {
      reason,
    });
  },

  banSeller: async (sellerId: string, reason: string): Promise<void> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) return;
    await apiClient.post<void>(`/admin/users/${sellerId}/ban`, { reason });
  },

  reclassifySellerMerchant: async (
    sellerId: string,
    reason: string
  ): Promise<void> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) return;
    await apiClient.post<void>(
      `/admin/users/${sellerId}/reclassify-merchant`,
      { reason }
    );
  },
};
