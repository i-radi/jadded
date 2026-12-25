import type { AdminAuditEntry } from "@/types/admin-audit";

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
  coverThumbnailUrl?: string | null;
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
  thumbnailUrl?: string | null;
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
  hasVideo?: boolean;
  videoDurationSeconds?: number | null;
  videoSizeBytes?: number | null;
}

export interface ModerationActionBody {
  note?: string | null;
}

/** Every listing status, plus soft-deleted rows (R52). No status = all non-deleted. */
export const ADMIN_LISTING_STATUSES = [
  "Approved",
  "PendingReview",
  "NeedsRevision",
  "SuspendedByReports",
  "Rejected",
  "Expired",
  "Sold",
  "Draft",
  "Deleted",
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
  coverThumbnailUrl?: string | null;
  openReportsCount: number;
  approvedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

/** `GET /admin/listings/{id}`: read-only, any status including deleted. */
export interface AdminListingReport {
  id: string;
  reason: string;
  details?: string | null;
  status: string;
  reporterName?: string | null;
  resolutionNote?: string | null;
  createdAt: string;
}

export interface AdminListingDetail {
  id: string;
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
  categoryNameAr: string;
  categoryNameEn: string;
  governorateNameAr: string;
  governorateNameEn: string;
  districtNameAr: string;
  districtNameEn: string;
  sellerId: string;
  sellerName: string;
  sellerEmail: string;
  sellerPhoneNumber?: string | null;
  createdAt: string;
  approvedAt?: string | null;
  firstPublishedAt?: string | null;
  expiresAt?: string | null;
  soldAt?: string | null;
  isDeleted: boolean;
  deletedAt?: string | null;
  viewCount?: number;
  phoneClickCount?: number;
  whatsAppClickCount?: number;
  reports: AdminListingReport[];
  history: AdminAuditEntry[];
  hasVideo?: boolean;
  videoDurationSeconds?: number | null;
  videoSizeBytes?: number | null;
}
