export const listingsKeys = {
  all: ["listings"] as const,
  quota: () => [...listingsKeys.all, "quota"] as const,
  categories: () => [...listingsKeys.all, "categories"] as const,
  activeGeo: () => [...listingsKeys.all, "active-geo"] as const,
  myPaged: (params: unknown) => [...listingsKeys.all, "my", params] as const,
  detail: (id: string) => [...listingsKeys.all, "detail", id] as const,
};
