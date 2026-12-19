import { z } from "zod";
import { createTranslator, type TranslateFn } from "@/lib/i18n";

export function createListingSchema(t: TranslateFn) {
  return z
    .object({
      categoryId: z.string().min(1, t("val.listingCategoryRequired")),
      districtId: z.string().min(1, t("val.listingDistrictRequired")),
      title: z
        .string()
        .trim()
        .min(5, t("val.listingTitleMin"))
        .max(120, t("val.listingTitleMax")),
      description: z
        .string()
        .trim()
        .min(10, t("val.listingDescMin"))
        .max(3000, t("val.listingDescMax")),
      priceEgp: z.number().positive(t("val.listingPricePositive")),
      isNegotiable: z.boolean(),
      hasDelivery: z.boolean(),
      condition: z.enum([
        "NewSealed",
        "LikeNew",
        "UsedGood",
        "NeedsMaintenance",
      ]),
      defectDescription: z.string().trim().max(1000).optional(),
    })
    .superRefine((data, ctx) => {
      if (
        data.condition === "NeedsMaintenance" &&
        (!data.defectDescription || data.defectDescription.trim().length < 10)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: t("val.listingDefectMin"),
          path: ["defectDescription"],
        });
      }
    });
}

const defaultT = createTranslator("en");
export const listingSchema = createListingSchema(defaultT);
export type ListingFormValues = z.infer<typeof listingSchema>;
