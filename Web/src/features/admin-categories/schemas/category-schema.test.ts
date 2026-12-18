import { describe, expect, it } from "vitest";
import { createTranslator } from "@/lib/i18n";
import { createCategorySchema } from "@/features/admin-categories/schemas/category-schema";

describe("admin category schema", () => {
  const t = createTranslator("en");
  const schema = createCategorySchema(t);

  it("validates valid category payload including 0 auto-approve cap", () => {
    const result = schema.safeParse({
      parentId: null,
      nameAr: "ثلاجات",
      nameEn: "Refrigerators",
      slug: "refrigerators",
      icon: "snowflake",
      attributeSchemaJson: JSON.stringify({ fields: [] }),
      minAllowedPriceEgp: 2000,
      autoApproveMaxPriceEgp: 0,
      forceAdminReview: true,
      displayOrder: 1,
    });
    expect(result.success).toBe(true);
  });

  it("rejects invalid slug, invalid schema JSON, or auto-approve < min price", () => {
    expect(
      schema.safeParse({
        nameAr: "ثلاجات",
        nameEn: "Refrigerators",
        slug: "Invalid Slug!",
        attributeSchemaJson: JSON.stringify({ fields: [] }),
        minAllowedPriceEgp: 100,
        autoApproveMaxPriceEgp: 500,
        forceAdminReview: false,
        displayOrder: 1,
      }).success
    ).toBe(false);

    expect(
      schema.safeParse({
        nameAr: "ثلاجات",
        nameEn: "Refrigerators",
        slug: "refrigerators",
        attributeSchemaJson: "{}",
        minAllowedPriceEgp: 100,
        autoApproveMaxPriceEgp: 500,
        forceAdminReview: false,
        displayOrder: 1,
      }).success
    ).toBe(false);

    expect(
      schema.safeParse({
        nameAr: "ثلاجات",
        nameEn: "Refrigerators",
        slug: "refrigerators",
        attributeSchemaJson: JSON.stringify({ fields: [] }),
        minAllowedPriceEgp: 1000,
        autoApproveMaxPriceEgp: 500,
        forceAdminReview: false,
        displayOrder: 1,
      }).success
    ).toBe(false);
  });
});
