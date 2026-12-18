import AsyncStorage from '@react-native-async-storage/async-storage'

export const GEO_LOCATION_KEY = 'jadded.geo.location'

export type GeoRadiusPreset = 0 | 10 | 25 | null

export interface SavedGeoLocation {
  governorateId: string | null
  districtId: string | null
  radiusKm: GeoRadiusPreset
}

export async function loadSavedGeoLocation(): Promise<SavedGeoLocation | null> {
  try {
    const raw = await AsyncStorage.getItem(GEO_LOCATION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SavedGeoLocation>
    const radius =
      parsed.radiusKm === 0 || parsed.radiusKm === 10 || parsed.radiusKm === 25 ? parsed.radiusKm : null
    return {
      governorateId: typeof parsed.governorateId === 'string' ? parsed.governorateId : null,
      districtId: typeof parsed.districtId === 'string' ? parsed.districtId : null,
      radiusKm: radius,
    }
  } catch {
    return null
  }
}

export async function saveGeoLocation(location: SavedGeoLocation): Promise<void> {
  try {
    await AsyncStorage.setItem(GEO_LOCATION_KEY, JSON.stringify(location))
  } catch {
    // Ignore storage write errors so browsing is never blocked.
  }
}

export async function clearSavedGeoLocation(): Promise<void> {
  try {
    await AsyncStorage.removeItem(GEO_LOCATION_KEY)
  } catch {
    // Ignore storage errors.
  }
}
