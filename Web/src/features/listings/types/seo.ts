import type { PublicListingSummary } from "@/features/listings/types";

/** `GET /api/seo/resolve` (STORY-059). */
export interface LandingResolution {
  categoryId?: string | null;
  categoryNameAr?: string | null;
  categoryNameEn?: string | null;
  districtId?: string | null;
  districtNameAr?: string | null;
  districtNameEn?: string | null;
  canonicalCategorySlug?: string | null;
  canonicalDistrictSlug?: string | null;
  count: number;
}

export interface LandingArea {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  count: number;
  lastModified?: string | null;
}

/** `GET /api/seo/landing`. */
export interface LandingIndex {
  categories: (LandingArea & { parentSlug?: string | null })[];
  districts: LandingArea[];
  combos: {
    categorySlug: string;
    districtSlug: string;
    count: number;
    lastModified?: string | null;
  }[];
}

export interface SitemapListing {
  id: string;
  updatedAt: string;
}

/** `GET /api/listings/{id}/unavailable`. No seller or contact data. */
export interface UnavailableListing {
  state: "sold" | "expired";
  title: string;
  coverThumbnailUrl: string | null;
  categorySlug?: string | null;
  categoryNameAr?: string | null;
  categoryNameEn?: string | null;
  districtNameAr?: string | null;
  districtNameEn?: string | null;
  since: string;
  similar: PublicListingSummary[];
}
