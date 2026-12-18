import { callApi } from '@/lib/api/http'

export interface DistrictCatalogDto {
  id: string
  governorateId: string
  slug: string
  nameEn: string
  nameAr: string
  latitude?: number | null
  longitude?: number | null
  isActive: boolean
  displayOrder?: number
}

export interface GovernorateCatalogDto {
  id: string
  slug: string
  nameEn: string
  nameAr: string
  latitude?: number | null
  longitude?: number | null
  isActive: boolean
  displayOrder?: number
  districts: DistrictCatalogDto[]
}

export interface JoinGeoWaitlistPayload {
  governorateId: string
  districtId?: string | null
  phoneNumber?: string | null
  email?: string | null
}

export interface JoinGeoWaitlistResponse {
  id: string
  governorateId: string
  districtId?: string | null
  alreadyJoined: boolean
}

export async function getGeoCatalog(): Promise<GovernorateCatalogDto[]> {
  return callApi<GovernorateCatalogDto[]>('/api/geo/catalog', {
    method: 'GET',
    auth: false,
  })
}

export async function getActiveGeo(): Promise<GovernorateCatalogDto[]> {
  return callApi<GovernorateCatalogDto[]>('/api/geo/active', {
    method: 'GET',
    auth: false,
  })
}

export async function joinGeoWaitlist(payload: JoinGeoWaitlistPayload): Promise<JoinGeoWaitlistResponse> {
  return callApi<JoinGeoWaitlistResponse>('/api/geo/waitlist', {
    method: 'POST',
    body: payload,
  })
}
