export const geoKeys = {
  all: ["geo"] as const,
  catalog: () => [...geoKeys.all, "catalog"] as const,
  active: () => [...geoKeys.all, "active"] as const,
};
