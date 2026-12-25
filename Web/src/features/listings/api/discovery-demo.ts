import type {
  PagedResult,
  PublicFeedQuery,
  PublicListingDetail,
  PublicListingSummary,
} from "@/features/listings/types";

/**
 * In-memory sample data used only when NEXT_PUBLIC_DEMO_MODE=true, so the
 * discovery feed, detail page and favorites work without the .NET API.
 */
const DEMO_PARENT_BY_CATEGORY: Record<string, string> = {
  "cat-fridges": "cat-appliances",
};

const DEMO_LISTINGS: PublicListingDetail[] = [
  {
    id: "lst-demo-1",
    title: "ثلاجة سامسونج ديجيتال 450 لتر",
    description: "ثلاجة بحالة ممتازة استخدام سنتين، تعمل بكفاءة عالية.",
    priceEgp: 14500,
    isNegotiable: true,
    condition: "LikeNew",
    defectDescription: null,
    hasDelivery: false,
    isFeatured: false,
    attributesJson: JSON.stringify({
      brand: "Samsung",
      capacityLiters: 450,
      noFrost: true,
    }),
    categoryId: "cat-fridges",
    categoryNameAr: "ثلاجات",
    categoryNameEn: "Refrigerators",
    governorateId: "gov-alex",
    governorateNameAr: "الإسكندرية",
    governorateNameEn: "Alexandria",
    districtId: "dist-smouha",
    districtNameAr: "سموحة",
    districtNameEn: "Smouha",
    photos: [],
    seller: {
      id: "usr-demo-1",
      displayName: "أحمد محمد",
      accountType: "Individual",
      showroomName: null,
      isVerifiedMerchant: false,
      memberSince: "2026-03-01T10:00:00Z",
    },
    viewCount: 128,
    isFavorite: false,
    isOwner: false,
    createdAt: "2026-12-18T10:00:00Z",
    approvedAt: "2026-12-18T12:00:00Z",
  },
  {
    id: "lst-demo-2",
    title: "ثلاجة توشيبا 16 قدم تحتاج صيانة",
    description: "الثلاجة تعمل لكن التبريد ضعيف في الفريزر، مناسبة لفني صيانة.",
    priceEgp: 3500,
    isNegotiable: false,
    condition: "NeedsMaintenance",
    defectDescription: "الكمبروسر يحتاج شحن فريون وتغيير جوان الباب.",
    hasDelivery: true,
    isFeatured: false,
    attributesJson: JSON.stringify({ brand: "Toshiba", capacityLiters: 355 }),
    categoryId: "cat-fridges",
    categoryNameAr: "ثلاجات",
    categoryNameEn: "Refrigerators",
    governorateId: "gov-alex",
    governorateNameAr: "الإسكندرية",
    governorateNameEn: "Alexandria",
    districtId: "dist-gleem",
    districtNameAr: "جليم",
    districtNameEn: "Gleem",
    photos: [],
    seller: {
      id: "usr-demo-2",
      displayName: "معرض البيت السعيد",
      accountType: "Merchant",
      showroomName: "معرض البيت السعيد",
      isVerifiedMerchant: true,
      memberSince: "2026-05-10T10:00:00Z",
    },
    viewCount: 42,
    isFavorite: false,
    isOwner: false,
    createdAt: "2026-12-20T09:00:00Z",
    approvedAt: "2026-12-20T11:00:00Z",
  },
];

const demoFavoriteIds = new Set<string>();

const DEMO_DISTANCE_KM: Record<string, Record<string, number>> = {
  "dist-smouha": { "dist-smouha": 0, "dist-gleem": 4.2 },
  "dist-gleem": { "dist-gleem": 0, "dist-smouha": 4.2 },
};

function toSummary(
  listing: PublicListingDetail,
  originDistrictId?: string
): PublicListingSummary {
  const distance = originDistrictId
    ? (DEMO_DISTANCE_KM[originDistrictId]?.[listing.districtId] ?? 12)
    : null;
  return {
    id: listing.id,
    title: listing.title,
    priceEgp: listing.priceEgp,
    isNegotiable: listing.isNegotiable,
    condition: listing.condition,
    hasDelivery: listing.hasDelivery,
    isFeatured: listing.isFeatured,
    categoryId: listing.categoryId,
    categoryNameAr: listing.categoryNameAr,
    categoryNameEn: listing.categoryNameEn,
    governorateId: listing.governorateId,
    districtId: listing.districtId,
    districtNameAr: listing.districtNameAr,
    districtNameEn: listing.districtNameEn,
    coverPhotoUrl: listing.photos.find((p) => p.isCover)?.url ?? null,
    distanceKm: distance,
    sellerAccountType: listing.seller.accountType,
    sellerIsVerifiedMerchant: listing.seller.isVerifiedMerchant,
    isFavorite: demoFavoriteIds.has(listing.id),
    createdAt: listing.createdAt,
  };
}

function paginate<T>(items: T[], page: number, pageSize: number): PagedResult<T> {
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page,
    pageSize,
    totalCount: items.length,
  };
}

export const discoveryDemo = {
  listFeed(query: PublicFeedQuery): PagedResult<PublicListingSummary> {
    const search = query.search?.toLowerCase();
    const items = DEMO_LISTINGS.map((listing) =>
      toSummary(listing, query.districtId)
    )
      .filter(
        (item) =>
          !query.categoryId ||
          item.categoryId === query.categoryId ||
          DEMO_PARENT_BY_CATEGORY[item.categoryId] === query.categoryId
      )
      .filter((item) => !query.condition || item.condition === query.condition)
      .filter(
        (item) => !query.individualsOnly || item.sellerAccountType !== "Merchant"
      )
      .filter(
        (item) => query.minPrice === undefined || item.priceEgp >= query.minPrice
      )
      .filter(
        (item) => query.maxPrice === undefined || item.priceEgp <= query.maxPrice
      )
      .filter((item) => !search || item.title.toLowerCase().includes(search))
      .filter((item) => !query.hasVideo || item.hasVideo === true)
      .filter(
        (item) =>
          query.radiusKm === undefined ||
          item.distanceKm === null ||
          item.distanceKm <= query.radiusKm
      )
      .sort((a, b) => {
        if (query.sort === "newest") {
          return b.createdAt.localeCompare(a.createdAt);
        }
        if (query.sort === "price_asc") return a.priceEgp - b.priceEgp;
        if (query.sort === "price_desc") return b.priceEgp - a.priceEgp;
        return (
          Number(b.isFeatured) - Number(a.isFeatured) ||
          (a.distanceKm ?? 0) - (b.distanceKm ?? 0)
        );
      });
    return paginate(items, query.page, query.pageSize);
  },

  getDetail(id: string): PublicListingDetail | null {
    const found = DEMO_LISTINGS.find((listing) => listing.id === id);
    return found ? { ...found, isFavorite: demoFavoriteIds.has(id) } : null;
  },

  listFavorites(page: number, pageSize: number): PagedResult<PublicListingSummary> {
    const items = DEMO_LISTINGS.filter((listing) =>
      demoFavoriteIds.has(listing.id)
    ).map((listing) => toSummary(listing));
    return paginate(items, page, pageSize);
  },

  setFavorite(id: string, isFavorite: boolean): void {
    if (isFavorite) demoFavoriteIds.add(id);
    else demoFavoriteIds.delete(id);
  },
};
