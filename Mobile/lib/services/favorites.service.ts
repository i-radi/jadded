import { callApi } from '@/lib/api/http'
import type { PagedResult } from '@/lib/types/api.types'
import type { PublicListingSummary } from '@/lib/services/listings.service'

export interface FavoriteToggleResponse {
  listingId: string
  isFavorite: boolean
}

export interface ListFavoritesParams {
  page?: number
  pageSize?: number
}

/** Saved listings of the signed-in user (newest favorite first, publicly visible only). */
export async function listFavorites(params?: ListFavoritesParams): Promise<PagedResult<PublicListingSummary>> {
  return callApi<PagedResult<PublicListingSummary>>('/api/favorites', {
    method: 'GET',
    query: {
      page: params?.page,
      pageSize: params?.pageSize,
    },
  })
}

/** Idempotent. */
export async function addFavorite(listingId: string): Promise<FavoriteToggleResponse> {
  return callApi<FavoriteToggleResponse>(`/api/favorites/${listingId}`, {
    method: 'POST',
  })
}

/** Idempotent; the API answers 204 with no body. */
export async function removeFavorite(listingId: string): Promise<void> {
  await callApi(`/api/favorites/${listingId}`, {
    method: 'DELETE',
  })
}

export async function setFavorite(listingId: string, isFavorite: boolean): Promise<void> {
  if (isFavorite) {
    await addFavorite(listingId)
  } else {
    await removeFavorite(listingId)
  }
}
