import { create } from "zustand";
import { persist } from "zustand/middleware";

export type GeoRadiusKm = 0 | 10 | 25 | null;

export interface GeoLocationPayload {
  governorateId: string | null;
  districtId?: string | null;
  radiusKm?: GeoRadiusKm;
}

interface GeoState {
  governorateId: string | null;
  districtId: string | null;
  radiusKm: GeoRadiusKm;
  setLocation: (location: GeoLocationPayload) => void;
  resetToDefault: () => void;
}

/**
 * Persisted buyer location preference (Zustand + localStorage).
 * Default null values resolve to Alexandria (Full Governorate) via the geo catalog.
 */
export const useGeoStore = create<GeoState>()(
  persist(
    (set) => ({
      governorateId: null,
      districtId: null,
      radiusKm: null,
      setLocation: (location) =>
        set((state) => ({
          governorateId: location.governorateId,
          districtId:
            location.districtId !== undefined ? location.districtId : null,
          radiusKm:
            location.radiusKm !== undefined
              ? location.radiusKm
              : state.radiusKm,
        })),
      resetToDefault: () =>
        set({
          governorateId: null,
          districtId: null,
          radiusKm: null,
        }),
    }),
    {
      name: "jadded-geo-location",
      partialize: (state) => ({
        governorateId: state.governorateId,
        districtId: state.districtId,
        radiusKm: state.radiusKm,
      }),
    }
  )
);
