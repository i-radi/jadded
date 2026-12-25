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

/** Why a listing was rejected. Seller-only; never on public DTOs. */
export type RejectionSource = 'moderation' | 'takedown' | 'reports' | 'ban'

export interface SellerQuotaStatus {
  planCode: string
  activeListingsCount: number
  /** `null` = unlimited (Sprint 7 plans). */
  maxActiveListings: number | null
  remainingSlots: number | null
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
  /** Leave the property out to keep the saved video; `null` removes it. */
  videoId?: string | null
}

/** Seller-only lifecycle fields (STORY-048). The API decides which actions are allowed. */
export interface ListingLifecycle {
  canRenew?: boolean
  canReactivate?: boolean
  canResubmit?: boolean
  expiresAt?: string | null
  soldAt?: string | null
}

export interface SellerListingSummary extends ListingLifecycle {
  id: string
  title: string
  priceEgp: number
  status: ListingStatus
  condition: ListingCondition
  coverPhotoUrl?: string | null
  moderationNote?: string | null
  rejectionSource?: RejectionSource | null
  createdAt: string
}

export interface ListingDetail extends ListingLifecycle {
  id: string
  title: string
  description: string
  priceEgp: number
  status: ListingStatus
  condition: ListingCondition
  defectDescription?: string | null
  moderationNote?: string | null
  rejectionSource?: RejectionSource | null
  categoryId: string
  governorateId?: string | null
  districtId: string
  isNegotiable?: boolean
  hasDelivery?: boolean
  attributesJson?: string | null
  photos: ListingPhotoDto[]
  hasVideo?: boolean
  /** Why an admin removed the video. */
  videoRemovedReason?: string | null
  createdAt: string
}

export interface CategorySubcategoryItem {
  id: string
  slug: string
  nameEn: string
  nameAr: string
  minAllowedPriceEgp?: number | null
  attributeSchemaJson?: string | null
  allowsVideo?: boolean
}

export interface CategoryTreeItem {
  id: string
  slug: string
  nameEn: string
  nameAr: string
  subcategories: CategorySubcategoryItem[]
  allowsVideo?: boolean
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
    // Several photos in one request can be slow on a mobile network.
    timeoutMs: 120_000,
  })
}

export interface UploadedListingVideo {
  videoId: string
  durationSeconds: number
  sizeBytes: number
}

export async function uploadListingVideo(asset: Required<UploadMediaAsset>): Promise<UploadedListingVideo> {
  const formData = new FormData()
  formData.append('file', { uri: asset.uri, name: asset.name, type: asset.type } as unknown as Blob)

  return callApi<UploadedListingVideo>('/api/listings/media/video', {
    method: 'POST',
    body: formData,
    timeoutMs: 180_000,
  })
}

export interface ListingVideoLink {
  /** Signed and short-lived. */
  url: string
  expiresAt: string
  contentType: string
}

export async function getListingVideo(listingId: string): Promise<ListingVideoLink> {
  return callApi<ListingVideoLink>(`/api/listings/${listingId}/video`, {
    method: 'GET',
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

export async function renewListing(id: string): Promise<void> {
  await callApi(`/api/listings/${id}/renew`, {
    method: 'POST',
  })
}

export async function reactivateListing(id: string): Promise<void> {
  await callApi(`/api/listings/${id}/reactivate`, {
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

// ---------------------------------------------------------------------------
// Public discovery (Sprint 6: STORY-021, 022, 023, 024)
// ---------------------------------------------------------------------------

export const LISTING_CONDITIONS: ListingCondition[] = ['NewSealed', 'LikeNew', 'UsedGood', 'NeedsMaintenance']

export type SellerAccountType = 'Individual' | 'Merchant'

/** `0` = same district only; `10` / `25` km; omitted = whole governorate. */
export type FeedRadiusKm = 0 | 10 | 25

export interface PublicListingSummary {
  id: string
  title: string
  priceEgp: number
  isNegotiable: boolean
  condition: ListingCondition
  hasDelivery: boolean
  isFeatured: boolean
  categoryId: string
  categoryNameAr: string
  categoryNameEn: string
  governorateId: string
  districtId: string
  districtNameAr: string
  districtNameEn: string
  coverPhotoUrl: string | null
  distanceKm: number | null
  sellerAccountType: SellerAccountType
  sellerIsVerifiedMerchant: boolean
  isFavorite: boolean
  hasVideo?: boolean
  createdAt: string
}

/** `nearest` is the server default; the others order purely by date or price. */
export const LISTING_SORTS = ['nearest', 'newest', 'price_asc', 'price_desc'] as const
export type ListingSort = (typeof LISTING_SORTS)[number]

export interface ListPublicListingsParams {
  governorateId?: string | null
  districtId?: string | null
  radiusKm?: FeedRadiusKm | null
  categoryId?: string | null
  condition?: ListingCondition | null
  minPrice?: number | null
  maxPrice?: number | null
  individualsOnly?: boolean
  search?: string | null
  sort?: ListingSort
  hasVideo?: boolean
  page?: number
  pageSize?: number
}

export interface PublicListingPhoto {
  id: string
  url: string
  sortOrder: number
  isCover: boolean
}

export interface PublicListingSeller {
  id: string
  displayName: string
  accountType: SellerAccountType
  showroomName: string | null
  isVerifiedMerchant: boolean
  memberSince: string
  /** Absolute URL, or a relative `/api/auth/avatars/...` path. */
  avatarUrl?: string | null
}

export interface PublicListingDetail {
  id: string
  title: string
  description: string
  priceEgp: number
  isNegotiable: boolean
  condition: ListingCondition
  defectDescription: string | null
  hasDelivery: boolean
  isFeatured: boolean
  attributesJson: string
  categoryId: string
  categoryNameAr: string
  categoryNameEn: string
  governorateId: string
  governorateNameAr: string
  governorateNameEn: string
  districtId: string
  districtNameAr: string
  districtNameEn: string
  photos: PublicListingPhoto[]
  seller: PublicListingSeller
  viewCount: number
  isFavorite: boolean
  isOwner: boolean
  /** The signed-in viewer blocked this seller. */
  isSellerBlocked?: boolean
  hasVideo?: boolean
  createdAt: string
  approvedAt: string | null
}

export type ContactChannel = 'phone' | 'whatsapp'

export interface ContactRevealResponse {
  channel: ContactChannel
  phoneNumber: string
  whatsAppUrl: string
}

/**
 * Public discovery feed. The session token is attached when one exists (so `isFavorite` is
 * personalised), but guests can call it too.
 */
export async function listPublicListings(
  params?: ListPublicListingsParams,
): Promise<PagedResult<PublicListingSummary>> {
  const search = params?.search?.trim()
  const hasDistrict = Boolean(params?.districtId)
  return callApi<PagedResult<PublicListingSummary>>('/api/listings', {
    method: 'GET',
    query: {
      governorateId: params?.governorateId,
      districtId: params?.districtId,
      // The API ignores radiusKm without an origin district, so never send it alone.
      radiusKm: hasDistrict ? params?.radiusKm : undefined,
      categoryId: params?.categoryId,
      condition: params?.condition,
      minPrice: params?.minPrice,
      maxPrice: params?.maxPrice,
      individualsOnly: params?.individualsOnly ? true : undefined,
      search: search ? search.slice(0, 100) : undefined,
      sort: params?.sort === 'nearest' ? undefined : params?.sort,
      hasVideo: params?.hasVideo ? true : undefined,
      page: params?.page,
      pageSize: params?.pageSize,
    },
  })
}

/** Public listing detail. Each call counts as a view unless the caller is the seller. */
export async function getPublicListing(id: string): Promise<PublicListingDetail> {
  return callApi<PublicListingDetail>(`/api/listings/${id}`, {
    method: 'GET',
  })
}

/**
 * Reveals the seller phone / WhatsApp link. Throws `ApiRequestError` with code
 * `CONTACT_AUTH_REQUIRED` (guest), `RATE_LIMITED` (30/hour), `SELLER_CONTACT_UNAVAILABLE`
 * or `LISTING_NOT_FOUND`.
 */
export async function revealListingContact(
  listingId: string,
  channel: ContactChannel,
): Promise<ContactRevealResponse> {
  return callApi<ContactRevealResponse>(`/api/listings/${listingId}/contact-reveal`, {
    method: 'POST',
    body: { channel },
  })
}
