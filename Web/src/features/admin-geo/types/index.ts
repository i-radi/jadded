export interface AdminGovernorate {
  id: string;
  nameAr: string;
  nameEn: string;
  slug: string;
  isActive: boolean;
  districtCount: number;
  activeDistrictCount: number;
  waitlistCount: number;
  displayOrder: number;
}

export interface AdminDistrict {
  id: string;
  governorateId: string;
  nameAr: string;
  nameEn: string;
  slug: string;
  latitude: number;
  longitude: number;
  isActive: boolean;
  waitlistCount: number;
  displayOrder: number;
}

/** Body of `PUT /admin/geo/districts/{id}`; create adds `governorateId`. */
export interface DistrictFormPayload {
  nameAr: string;
  nameEn: string;
  slug: string;
  latitude: number;
  longitude: number;
  displayOrder: number;
  isActive: boolean;
}

export interface CreateDistrictPayload extends DistrictFormPayload {
  governorateId: string;
}
