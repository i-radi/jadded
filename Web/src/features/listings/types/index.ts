export type ListingCondition =
  | "NewSealed"
  | "LikeNew"
  | "UsedGood"
  | "NeedsMaintenance";

export type ListingStatus =
  | "Draft"
  | "PendingReview"
  | "Approved"
  | "NeedsRevision"
  | "Rejected"
  | "Sold"
  | "Expired"
  | "SuspendedByReports";

/** Why a listing was rejected; seller-facing responses only. */
export type ListingRejectionSource =
  | "moderation"
  | "takedown"
  | "reports"
  | "ban";

export interface UploadedListingMedia {
  storageKey: string;
  url: string;
  contentType: string;
  sizeBytes: number;
}

export interface ListingPhotoItem {
  storageKey: string;
  url: string;
  contentType: string;
  sizeBytes: number;
  sortOrder: number;
  isCover: boolean;
  thumbnailUrl?: string | null;
}

export type ListingPhotoDto = ListingPhotoItem;

export interface UploadListingMediaResponse {
  files: UploadedListingMedia[];
}

/** `POST /listings/media/video` */
export interface UploadListingVideoResponse {
  videoId: string;
  durationSeconds: number;
  sizeBytes: number;
}

export interface SellerQuotaStatus {
  activeListingsCount: number;
  /** `null` = unlimited (paid plans). */
  maxActiveListings: number | null;
  /** `null` = unlimited (paid plans). */
  remainingSlots: number | null;
  planCode: string;
  listingDurationDays: number;
}

export interface CreateListingPayload {
  categoryId: string;
  districtId: string;
  title: string;
  description: string;
  priceEgp: number;
  isNegotiable: boolean;
  hasDelivery: boolean;
  condition: ListingCondition;
  defectDescription?: string | null;
  attributesJson: string;
  photos: ListingPhotoDto[];
  /** Update: omitted = keep, `null` = remove, an id = replace (STORY-038). */
  videoId?: string | null;
}

export interface SellerListingSummary {
  id: string;
  title: string;
  priceEgp: number;
  condition: ListingCondition;
  status: ListingStatus;
  categoryNameAr: string;
  categoryNameEn: string;
  districtNameAr: string;
  districtNameEn: string;
  coverPhotoUrl: string | null;
  coverThumbnailUrl?: string | null;
  moderationNote?: string | null;
  rejectionSource?: ListingRejectionSource | null;
  expiresAt?: string | null;
  soldAt?: string | null;
  canRenew?: boolean;
  canReactivate?: boolean;
  canResubmit?: boolean;
  createdAt: string;
  /** Sprint 7 boost state (present when the API returns it). */
  isFeatured?: boolean;
  featuredUntil?: string | null;
}

/** `POST /listings/{id}/boost` */
export interface BoostListingResponse {
  listingId: string;
  isFeatured: boolean;
  featuredUntil: string;
  boostsRemaining: number;
}

export interface ListingDetail {
  id: string;
  categoryId: string;
  districtId: string;
  governorateId: string;
  title: string;
  description: string;
  priceEgp: number;
  isNegotiable: boolean;
  hasDelivery: boolean;
  condition: ListingCondition;
  defectDescription?: string | null;
  attributesJson: string;
  status: ListingStatus;
  moderationNote?: string | null;
  rejectionSource?: ListingRejectionSource | null;
  expiresAt?: string | null;
  soldAt?: string | null;
  /** Seller actions, returned by the owner get-for-edit endpoint. */
  canRenew?: boolean;
  canReactivate?: boolean;
  canResubmit?: boolean;
  photos: ListingPhotoDto[];
  createdAt: string;
  hasVideo?: boolean;
  /** Why an Admin removed the video; cleared when a new one is attached. */
  videoRemovedReason?: string | null;
}

export interface CategoryAttributeField {
  key: string;
  labelAr: string;
  labelEn: string;
  type: "text" | "number" | "boolean" | "select";
  required?: boolean;
  options?: string[];
}

export interface CategoryOption {
  id: string;
  parentId: string | null;
  nameAr: string;
  nameEn: string;
  slug: string;
  attributeSchemaJson: string;
  minAllowedPriceEgp: number;
  subcategories?: CategoryOption[];
  allowsVideo?: boolean;
}

export interface GeoDistrictOption {
  id: string;
  nameAr: string;
  nameEn: string;
  slug: string;
  isActive: boolean;
}

export interface GeoOption {
  id: string;
  nameAr: string;
  nameEn: string;
  slug: string;
  isActive: boolean;
  districts: GeoDistrictOption[];
}

export type ListingReportReason =
  | "FakePrice"
  | "MisleadingCondition"
  | "DisguisedMerchant"
  | "AlreadySold"
  | "Scam"
  | "Inappropriate";

export interface CreateListingReportPayload {
  reason: ListingReportReason;
  details?: string | null;
}

export interface CreateListingReportResponse {
  id: string;
  listingId: string;
  status: string;
  autoHidden: boolean;
  openReportsCount: number;
}

// ---------------------------------------------------------------------------
// Sprint 6 — public discovery, detail, contact reveal & favorites
// ---------------------------------------------------------------------------

/** `PagedResult<T>` as returned by the .NET API (offset paging). */
export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export type SellerAccountType = "Individual" | "Merchant";

/** Radius filter values accepted by `GET /api/listings` (omitted = full governorate). */
export type FeedRadiusKm = 0 | 10 | 25;

export interface PublicListingSummary {
  id: string;
  title: string;
  priceEgp: number;
  isNegotiable: boolean;
  condition: ListingCondition;
  hasDelivery: boolean;
  isFeatured: boolean;
  categoryId: string;
  categoryNameAr: string;
  categoryNameEn: string;
  governorateId: string;
  districtId: string;
  districtNameAr: string;
  districtNameEn: string;
  coverPhotoUrl: string | null;
  coverThumbnailUrl?: string | null;
  distanceKm: number | null;
  sellerAccountType: SellerAccountType;
  sellerIsVerifiedMerchant: boolean;
  isFavorite: boolean;
  createdAt: string;
  hasVideo?: boolean;
}

export interface PublicListingPhoto {
  id: string;
  url: string;
  sortOrder: number;
  isCover: boolean;
  thumbnailUrl?: string | null;
}

export interface PublicListingSeller {
  id: string;
  displayName: string;
  accountType: SellerAccountType;
  showroomName: string | null;
  isVerifiedMerchant: boolean;
  memberSince: string;
  /** Absolute URL, or an API-relative `/api/auth/avatars/...` path. */
  avatarUrl?: string | null;
}

export interface PublicListingDetail {
  id: string;
  title: string;
  description: string;
  priceEgp: number;
  isNegotiable: boolean;
  condition: ListingCondition;
  defectDescription: string | null;
  hasDelivery: boolean;
  isFeatured: boolean;
  attributesJson: string;
  categoryId: string;
  categoryNameAr: string;
  categoryNameEn: string;
  governorateId: string;
  governorateNameAr: string;
  governorateNameEn: string;
  districtId: string;
  districtNameAr: string;
  districtNameEn: string;
  photos: PublicListingPhoto[];
  seller: PublicListingSeller;
  viewCount: number;
  isFavorite: boolean;
  isOwner: boolean;
  /** The signed-in viewer blocked this seller. */
  isSellerBlocked?: boolean;
  createdAt: string;
  approvedAt: string | null;
  hasVideo?: boolean;
}

/** Query string contract of `GET /api/listings`. */
export interface PublicFeedQuery {
  governorateId?: string;
  districtId?: string;
  radiusKm?: FeedRadiusKm;
  categoryId?: string;
  condition?: ListingCondition;
  minPrice?: number;
  maxPrice?: number;
  individualsOnly?: boolean;
  search?: string;
  /** Omitted = `nearest`. */
  sort?: "newest" | "price_asc" | "price_desc";
  page: number;
  pageSize: number;
  hasVideo?: true;
}

export type ContactChannel = "phone" | "whatsapp";

export interface ContactRevealResponse {
  channel: ContactChannel;
  phoneNumber: string;
  whatsAppUrl: string;
}

export interface FavoriteToggleResponse {
  listingId: string;
  isFavorite: boolean;
}

/** Row of `GET /api/blocks`. */
export interface BlockedUser {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  blockedAt: string;
}
