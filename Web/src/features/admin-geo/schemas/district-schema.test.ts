import { describe, expect, it } from "vitest";
import {
  createDistrictSchema,
  suggestDistrictSlug,
} from "@/features/admin-geo/schemas/district-schema";
import { createTranslator } from "@/lib/i18n";

const schema = createDistrictSchema(createTranslator("en"));
const valid = {
  nameAr: "بهيج",
  nameEn: "Bahig",
  slug: "bahig",
  latitude: 30.933,
  longitude: 29.6,
  displayOrder: 9,
  isActive: true,
};

describe("district schema", () => {
  it("accepts a valid district and trims names", () => {
    const parsed = schema.parse({ ...valid, nameEn: "  Bahig  " });
    expect(parsed.nameEn).toBe("Bahig");
  });

  it.each([
    ["nameAr", "   "],
    ["nameEn", "x".repeat(121)],
    ["slug", "Bad Slug"],
    ["slug", "double--hyphen"],
    ["slug", "a".repeat(81)],
    ["latitude", 21.9],
    ["latitude", Number.NaN],
    ["longitude", 37],
    ["displayOrder", -1],
    ["displayOrder", 10000],
    ["displayOrder", 1.5],
  ])("rejects %s = %s", (field, value) => {
    const result = schema.safeParse({ ...valid, [field]: value });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual([field]);
  });

  it("suggests slugs from the English name", () => {
    expect(suggestDistrictSlug("The 14 Buildings")).toBe("the-14-buildings");
    expect(suggestDistrictSlug("  El-Nakheel (New)! ")).toBe("el-nakheel-new");
    expect(suggestDistrictSlug("Sa'ad")).toBe("saad");
    expect(suggestDistrictSlug("a".repeat(79) + " b")).toBe("a".repeat(79));
  });
});
