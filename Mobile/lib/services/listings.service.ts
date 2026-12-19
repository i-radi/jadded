import { API_BASE, callApi } from '@/lib/api/http'
import type { PagedResult } from '@/lib/types/api.types'

export interface UploadedListingMedia {
  storageKey: string
  url: string
  contentType: string
  sizeBytes: number
}

export interface ListingPhotoItem {
  storageKey: string
  url: string
  contentType: string
  sizeBytes: number
  sortOrder: number
  isCover: boolean
}

export interface UploadListingMediaResponse {
  files: UploadedListingMedia[]
}

export interface UploadMediaAsset {
  uri: string
  name?: string
  type?: string
}

export type ListingCondition = 'NewSealed' | 'LikeNew' | 'UsedGood' | 'NeedsMaintenance'
export type ListingStatus =
  | 'Draft'
  | 'PendingReview'
  | 'Approved'
  | 'NeedsRevision'
  | 'Rejected'
  | 'Sold'
  | 'Expired'
  | 'SuspendedByReports'

export interface SellerQuotaStatus {
  planCode: string
  activeListingsCount: number
  maxActiveListings: number
  remainingSlots: number
  listingDurationDays: number
  isMerchant?: boolean
}

export interface ListingPhotoDto {
  id?: string
  storageKey: string
  url: string
  contentType: string
  sizeBytes: number
  sortOrder: number
  isCover: boolean
}

export interface CreateListingPayload {
  title: string
  description: string
  priceEgp: number
  categoryId: string
  districtId: string
  isNegotiable: boolean
  hasDelivery: boolean
  condition: ListingCondition
  defectDescription?: string | null
  attributesJson: string
  photos: ListingPhotoItem[]
}

export interface SellerListingSummary {
  id: string
  title: string
  priceEgp: number
  status: ListingStatus
  condition: ListingCondition
  coverPhotoUrl?: string | null
  moderationNote?: string | null
  createdAt: string
}

export interface ListingDetail {
  id: string
  title: string
  description: string
  priceEgp: number
  status: ListingStatus
  condition: ListingCondition
  defectDescription?: string | null
  moderationNote?: string | null
  categoryId: string
  governorateId?: string | null
  districtId: string
  isNegotiable?: boolean
  hasDelivery?: boolean
  attributesJson?: string | null
  photos: ListingPhotoDto[]
  createdAt: string
}

export interface CategorySubcategoryItem {
  id: string
  slug: string
  nameEn: string
  nameAr: string
  minAllowedPriceEgp?: number | null
  attributeSchemaJson?: string | null
}

export interface CategoryTreeItem {
  id: string
  slug: string
  nameEn: string
  nameAr: string
  subcategories: CategorySubcategoryItem[]
}

export function resolveListingMediaUrl(url: string): string {
  return url.startsWith('/') ? `${API_BASE}${url}` : url
}

export async function uploadListingMedia(assets: UploadMediaAsset[]): Promise<UploadListingMediaResponse> {
  const formData = new FormData()
  assets.forEach((asset, index) => {
    const filePayload = {
      uri: asset.uri,
      name: asset.name ?? `photo-${index + 1}.jpg`,
      type: asset.type ?? 'image/jpeg',
    }
    formData.append('files', filePayload as unknown as Blob)
  })

  return callApi<UploadListingMediaResponse>('/api/listings/media', {
    method: 'POST',
    body: formData,
    timeoutMs: 30_000,
  })
}

export async function getSellerQuota(): Promise<SellerQuotaStatus> {
  return callApi<SellerQuotaStatus>('/api/listings/quota', {
    method: 'GET',
  })
}

export async function createListing(
  payload: CreateListingPayload,
  idempotencyKey?: string,
): Promise<ListingDetail> {
  return callApi<ListingDetail>('/api/listings', {
    method: 'POST',
    body: payload,
    ...(idempotencyKey ? { headers: { 'X-Idempotency-Key': idempotencyKey } } : {}),
  })
}

export async function getCategoriesTree(): Promise<CategoryTreeItem[]> {
  return callApi<CategoryTreeItem[]>('/api/categories', {
    method: 'GET',
    auth: false,
  })
}

export interface ListMyListingsParams {
  page?: number
  pageSize?: number
  status?: ListingStatus
  search?: string
}

export async function listMyListings(
  params?: ListMyListingsParams,
): Promise<PagedResult<SellerListingSummary>> {
  return callApi<PagedResult<SellerListingSummary>>('/api/listings/mine', {
    method: 'GET',
    query: {
      page: params?.page,
      pageSize: params?.pageSize,
      status: params?.status,
      search: params?.search,
    },
  })
}

export async function getManagedListing(id: string): Promise<ListingDetail> {
  return callApi<ListingDetail>(`/api/listings/${id}/manage`, {
    method: 'GET',
  })
}

export async function updateListing(id: string, payload: CreateListingPayload): Promise<ListingDetail> {
  return callApi<ListingDetail>(`/api/listings/${id}`, {
    method: 'PUT',
    body: payload,
  })
}

export async function markListingSold(id: string): Promise<void> {
  await callApi(`/api/listings/${id}/mark-sold`, {
    method: 'POST',
  })
}

export async function resubmitListing(id: string): Promise<ListingDetail> {
  return callApi<ListingDetail>(`/api/listings/${id}/resubmit`, {
    method: 'POST',
  })
}

export async function deleteListing(id: string): Promise<void> {
  await callApi(`/api/listings/${id}`, {
    method: 'DELETE',
  })
}

export type ListingReportReason =
  | 'FakePrice'
  | 'MisleadingCondition'
  | 'DisguisedMerchant'
  | 'AlreadySold'
  | 'Scam'
  | 'Inappropriate'

export interface CreateListingReportPayload {
  reason: ListingReportReason
  details?: string | null
}

export interface CreateListingReportResponse {
  id: string
  listingId: string
  status: string
  autoHidden: boolean
  openReportsCount: number
}

export async function reportListing(
  listingId: string,
  payload: CreateListingReportPayload,
): Promise<CreateListingReportResponse> {
  return callApi<CreateListingReportResponse>(`/api/listings/${listingId}/reports`, {
    method: 'POST',
    body: payload,
  })
}
