export type ModerationListingCondition =
  | "NewSealed"
  | "LikeNew"
  | "UsedGood"
  | "NeedsMaintenance";

export type ModerationListingStatus =
  | "PendingReview"
  | "NeedsRevision"
  | "Approved"
  | "Rejected"
  | "Sold"
  | "Expired"
  | "SuspendedByReports"
  | "Draft";

export interface ModerationQueueItem {
  id: string;
  title: string;
  priceEgp: number;
  condition: ModerationListingCondition;
  status: ModerationListingStatus;
  categoryNameAr: string;
  categoryNameEn: string;
  districtNameAr: string;
  districtNameEn: string;
  sellerId: string;
  sellerName: string;
  sellerIsVerifiedMerchant: boolean;
  coverPhotoUrl: string | null;
  moderationNote?: string | null;
  createdAt: string;
  /** When the listing last entered the review queue. */
  reviewEnteredAt?: string | null;
}

export interface ModerationListingPhoto {
  storageKey: string;
  url: string;
  contentType: string;
  sizeBytes: number;
  sortOrder: number;
  isCover: boolean;
}

export interface ModerationListingDetail {
  id: string;
  categoryId: string;
  districtId: string;
  governorateId: string;
  title: string;
  description: string;
  priceEgp: number;
  isNegotiable: boolean;
  hasDelivery: boolean;
  condition: ModerationListingCondition;
  defectDescription?: string | null;
  attributesJson: string;
  status: ModerationListingStatus;
  moderationNote?: string | null;
  photos: ModerationListingPhoto[];
  createdAt: string;
}

export interface ModerationActionBody {
  note?: string | null;
}

export const ADMIN_LISTING_STATUSES = [
  "Approved",
  "SuspendedByReports",
  "Expired",
  "Sold",
] as const;

export type AdminListingStatus = (typeof ADMIN_LISTING_STATUSES)[number];

export interface AdminListing {
  id: string;
  title: string;
  priceEgp: number;
  status: ModerationListingStatus;
  sellerId: string;
  sellerName: string;
  sellerEmail: string;
  coverPhotoUrl: string | null;
  openReportsCount: number;
  approvedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}
