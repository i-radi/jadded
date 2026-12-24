import { z } from "zod";
import type { TranslateFn } from "@/lib/i18n";

export const DISTRICT_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const DISTRICT_SLUG_MAX = 80;
export const DISTRICT_NAME_MAX = 120;

/** Egypt's bounding box, matching the API rule. */
export const EGYPT_BOUNDS = {
  latitude: { min: 22.0, max: 31.7 },
  longitude: { min: 24.7, max: 36.9 },
} as const;

export function createDistrictSchema(t: TranslateFn) {
  const name = z
    .string()
    .trim()
    .min(1, t("val.districtNameRequired"))
    .max(DISTRICT_NAME_MAX, t("val.districtNameMax"));

  const coordinate = (bounds: { min: number; max: number }) =>
    z
      .number({ error: t("val.coordinateRequired") })
      .min(bounds.min, t("err.districtCoordinatesInvalid"))
      .max(bounds.max, t("err.districtCoordinatesInvalid"));

  return z.object({
    nameAr: name,
    nameEn: name,
    slug: z
      .string()
      .trim()
      .max(DISTRICT_SLUG_MAX, t("val.districtSlugInvalid"))
      .regex(DISTRICT_SLUG_REGEX, t("val.districtSlugInvalid")),
    latitude: coordinate(EGYPT_BOUNDS.latitude),
    longitude: coordinate(EGYPT_BOUNDS.longitude),
    displayOrder: z
      .number({ error: t("val.districtOrderRange") })
      .int(t("val.districtOrderRange"))
      .min(0, t("val.districtOrderRange"))
      .max(9999, t("val.districtOrderRange")),
    isActive: z.boolean(),
  });
}

export type DistrictFormValues = z.infer<
  ReturnType<typeof createDistrictSchema>
>;

/** Suggests a URL slug from the English name ("The 14 Buildings" -> "the-14-buildings"). */
export function suggestDistrictSlug(nameEn: string): string {
  return nameEn
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, DISTRICT_SLUG_MAX)
    .replace(/-+$/, "");
}
