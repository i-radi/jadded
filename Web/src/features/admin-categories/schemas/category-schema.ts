import { z } from "zod";
import { createTranslator, type TranslateFn } from "@/lib/i18n";

export const CATEGORY_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidAttributeSchemaJson(raw: string): boolean {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return false;
    }
    return Array.isArray((parsed as { fields?: unknown }).fields);
  } catch {
    return false;
  }
}

export function createCategorySchema(t: TranslateFn) {
  return z
    .object({
      parentId: z.string().nullable().optional(),
      nameAr: z.string().trim().min(2, t("val.categoryNameMin")).max(120),
      nameEn: z.string().trim().min(2, t("val.categoryNameMin")).max(120),
      slug: z
        .string()
        .trim()
        .regex(CATEGORY_SLUG_REGEX, t("val.categorySlugInvalid"))
        .max(120),
      icon: z.string().trim().max(64).optional(),
      attributeSchemaJson: z
        .string()
        .trim()
        .refine(isValidAttributeSchemaJson, t("val.categorySchemaJsonInvalid")),
      minAllowedPriceEgp: z.number().min(0, t("val.categoryMinPrice")),
      autoApproveMaxPriceEgp: z.number().min(0, t("val.categoryMinPrice")),
      forceAdminReview: z.boolean(),
      allowsVideo: z.boolean().optional(),
      displayOrder: z.number().int().min(0),
    })
    .superRefine((data, ctx) => {
      if (
        data.autoApproveMaxPriceEgp !== 0 &&
        data.autoApproveMaxPriceEgp < data.minAllowedPriceEgp
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: t("val.categoryAutoApproveRange"),
          path: ["autoApproveMaxPriceEgp"],
        });
      }
    });
}

const defaultT = createTranslator("en");
export const categorySchema = createCategorySchema(defaultT);
export type CategoryFormValues = z.infer<typeof categorySchema>;
