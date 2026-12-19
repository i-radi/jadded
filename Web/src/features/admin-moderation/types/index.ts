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
