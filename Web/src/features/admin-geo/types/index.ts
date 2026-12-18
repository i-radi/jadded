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
  isActive: boolean;
  waitlistCount: number;
  displayOrder: number;
}
