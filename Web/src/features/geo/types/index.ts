export interface GeoDistrict {
  id: string;
  nameAr: string;
  nameEn: string;
  slug: string;
  isActive: boolean;
  displayOrder: number;
}

export interface GeoGovernorate {
  id: string;
  nameAr: string;
  nameEn: string;
  slug: string;
  isActive: boolean;
  displayOrder: number;
  districts: GeoDistrict[];
}

export type GeoCatalogResponse = GeoGovernorate[];

export interface JoinGeoWaitlistPayload {
  governorateId: string;
  districtId?: string | null;
  phoneNumber?: string | null;
  email?: string | null;
}

export interface JoinGeoWaitlistResponse {
  id: string;
  governorateId: string;
  districtId: string | null;
  alreadyJoined: boolean;
}
