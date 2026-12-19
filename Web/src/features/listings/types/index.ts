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
}

export type ListingPhotoDto = ListingPhotoItem;

export interface UploadListingMediaResponse {
  files: UploadedListingMedia[];
}

export interface SellerQuotaStatus {
  activeListingsCount: number;
  maxActiveListings: number;
  remainingSlots: number;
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
  moderationNote?: string | null;
  expiresAt?: string | null;
  soldAt?: string | null;
  createdAt: string;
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
  expiresAt?: string | null;
  soldAt?: string | null;
  photos: ListingPhotoDto[];
  createdAt: string;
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
