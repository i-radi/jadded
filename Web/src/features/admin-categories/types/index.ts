export interface AdminCategory {
  id: string;
  parentId: string | null;
  parentNameAr?: string | null;
  parentNameEn?: string | null;
  isParent: boolean;
  nameAr: string;
  nameEn: string;
  slug: string;
  icon: string | null;
  attributeSchemaJson: string;
  minAllowedPriceEgp: number;
  autoApproveMaxPriceEgp: number;
  forceAdminReview: boolean;
  isActive: boolean;
  displayOrder: number;
  childCount: number;
  allowsVideo?: boolean;
}

export interface CategoryFormPayload {
  parentId?: string | null;
  nameAr: string;
  nameEn: string;
  slug: string;
  icon?: string | null;
  attributeSchemaJson: string;
  minAllowedPriceEgp: number;
  autoApproveMaxPriceEgp: number;
  forceAdminReview: boolean;
  isActive?: boolean;
  displayOrder: number;
  allowsVideo?: boolean;
}
