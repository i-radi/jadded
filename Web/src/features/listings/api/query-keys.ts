export const listingsKeys = {
  all: ["listings"] as const,
  quota: () => [...listingsKeys.all, "quota"] as const,
  categories: () => [...listingsKeys.all, "categories"] as const,
  activeGeo: () => [...listingsKeys.all, "active-geo"] as const,
  myPaged: (params: unknown) => [...listingsKeys.all, "my", params] as const,
  detail: (id: string) => [...listingsKeys.all, "detail", id] as const,
  feedAll: () => [...listingsKeys.all, "feed"] as const,
  feed: (params: unknown) => [...listingsKeys.feedAll(), params] as const,
  publicDetailAll: () => [...listingsKeys.all, "public-detail"] as const,
  publicDetail: (id: string) =>
    [...listingsKeys.publicDetailAll(), id] as const,
  blockedAll: () => [...listingsKeys.all, "blocked"] as const,
  blocked: (page: number) => [...listingsKeys.blockedAll(), page] as const,
  favoritesAll: () => [...listingsKeys.all, "favorites"] as const,
  favorites: (params: unknown) =>
    [...listingsKeys.favoritesAll(), params] as const,
};
