/**
 * Demo-mode mirror of the seeded Borg El Arab neighbourhoods, in catalog order:
 * the nine neighbourhoods first, then the general New Borg El Arab row.
 * Coordinates are approximate. Shared by the demo geo, listing and admin data.
 */
const ROWS: [string, string, string, string, number, number][] = [
  ["dist-borg-first", "الحي الأول", "First District", "borg-first-district", 30.895, 29.58],
  ["dist-borg-second", "الحي الثاني", "Second District", "borg-second-district", 30.885, 29.565],
  ["dist-borg-14", "الـ 14 عمارة", "The 14 Buildings", "borg-14-buildings", 30.9, 29.595],
  ["dist-borg-1800", "الـ 1800", "El 1800", "borg-el-1800", 30.87, 29.575],
  ["dist-borg-1200", "الـ 1200", "El 1200", "borg-el-1200", 30.876, 29.6],
  ["dist-borg-ebny", "ابني بيتك", "Ebny Beitak", "borg-ebny-beitak", 30.855, 29.55],
  ["dist-borg-army", "مساكن الجيش", "Army Housing", "borg-army-housing", 30.908, 29.57],
  ["dist-borg-old", "برج العرب القديم", "Old Borg El Arab", "old-borg-el-arab", 30.917, 29.533],
  ["dist-bahig", "بهيج", "Bahig", "bahig", 30.933, 29.6],
  ["dist-borg-general", "برج العرب الجديدة (عام)", "New Borg El Arab (general)", "new-borg-el-arab", 30.89, 29.575],
];

export const DEMO_BORG_DISTRICTS = ROWS.map(
  ([id, nameAr, nameEn, slug, latitude, longitude], index) => ({
    id,
    nameAr,
    nameEn,
    slug,
    latitude,
    longitude,
    isActive: true,
    displayOrder: index + 1,
  })
);
