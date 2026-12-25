import { env } from "@/config/env";
import { apiClient } from "@/lib/api/http-client";
import { AppError } from "@/lib/errors/app-error";
import { demoBlocks } from "@/features/listings/api/blocks-api";
import { discoveryDemo } from "@/features/listings/api/discovery-demo";
import type {
  ContactChannel,
  ContactRevealResponse,
  FavoriteToggleResponse,
  PagedResult,
  PublicFeedQuery,
  PublicListingDetail,
  PublicListingSummary,
} from "@/features/listings/types";

export const FAVORITES_PAGE_SIZE = 20;

/**
 * Sprint 6 public discovery endpoints (contract freeze):
 *   GET    /api/listings                      (anonymous)
 *   GET    /api/listings/{id}                 (anonymous, +1 view)
 *   POST   /api/listings/{id}/contact-reveal  (signed-in, 30/hour)
 *   GET    /api/favorites                     (signed-in)
 *   POST   /api/favorites/{listingId}         (signed-in, idempotent)
 *   DELETE /api/favorites/{listingId}         (signed-in, idempotent)
 */
export const discoveryApi = {
  listFeed: async (
    query: PublicFeedQuery
  ): Promise<PagedResult<PublicListingSummary>> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return discoveryDemo.listFeed(query);
    }
    return apiClient.get<PagedResult<PublicListingSummary>>("/listings", {
      query: {
        governorateId: query.governorateId,
        districtId: query.districtId,
        // radiusKm=0 ("same district") must be sent; only undefined is omitted.
        radiusKm: query.districtId ? query.radiusKm : undefined,
        categoryId: query.categoryId,
        condition: query.condition,
        minPrice: query.minPrice,
        maxPrice: query.maxPrice,
        individualsOnly: query.individualsOnly ? true : undefined,
        search: query.search,
        sort: query.sort,
        hasVideo: query.hasVideo,
        page: query.page,
        pageSize: query.pageSize,
      },
    });
  },

  getPublicListing: async (id: string): Promise<PublicListingDetail> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      const found = discoveryDemo.getDetail(id);
      if (!found) {
        throw new AppError({
          message: "Listing not found.",
          code: "NOT_FOUND",
          apiCode: "LISTING_NOT_FOUND",
          status: 404,
        });
      }
      return { ...found, isSellerBlocked: demoBlocks.has(found.seller.id) };
    }
    return apiClient.get<PublicListingDetail>(
      `/listings/${encodeURIComponent(id)}`
    );
  },

  revealContact: async (
    listingId: string,
    channel: ContactChannel
  ): Promise<ContactRevealResponse> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return {
        channel,
        phoneNumber: "+201012345678",
        whatsAppUrl: "https://wa.me/201012345678",
      };
    }
    return apiClient.post<ContactRevealResponse>(
      `/listings/${encodeURIComponent(listingId)}/contact-reveal`,
      { channel }
    );
  },

  listFavorites: async (params?: {
    page?: number;
    pageSize?: number;
  }): Promise<PagedResult<PublicListingSummary>> => {
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? FAVORITES_PAGE_SIZE;
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      return discoveryDemo.listFavorites(page, pageSize);
    }
    return apiClient.get<PagedResult<PublicListingSummary>>("/favorites", {
      query: { page, pageSize },
    });
  },

  addFavorite: async (listingId: string): Promise<FavoriteToggleResponse> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      discoveryDemo.setFavorite(listingId, true);
      return { listingId, isFavorite: true };
    }
    return apiClient.post<FavoriteToggleResponse>(
      `/favorites/${encodeURIComponent(listingId)}`
    );
  },

  removeFavorite: async (listingId: string): Promise<void> => {
    if (env.NEXT_PUBLIC_DEMO_MODE) {
      discoveryDemo.setFavorite(listingId, false);
      return;
    }
    await apiClient.delete<void>(`/favorites/${encodeURIComponent(listingId)}`);
  },
};
