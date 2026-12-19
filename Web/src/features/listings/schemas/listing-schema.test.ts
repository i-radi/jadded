import { describe, expect, it } from "vitest";
import { createTranslator } from "@/lib/i18n";
import { createListingSchema } from "@/features/listings/schemas/listing-schema";

describe("createListingSchema", () => {
  const t = createTranslator("en");
  const schema = createListingSchema(t);

  it("accepts valid listing payload", () => {
    const result = schema.safeParse({
      categoryId: "cat-fridges",
      districtId: "dist-smouha",
      title: "Samsung 450L Fridge",
      description: "Clean refrigerator used for two years in great condition.",
      priceEgp: 12000,
      isNegotiable: true,
      hasDelivery: false,
      condition: "UsedGood",
    });
    expect(result.success).toBe(true);
  });

  it("requires defectDescription >= 10 chars when condition is NeedsMaintenance", () => {
    const missingDefect = schema.safeParse({
      categoryId: "cat-fridges",
      districtId: "dist-smouha",
      title: "Samsung 450L Fridge",
      description: "Clean refrigerator used for two years in great condition.",
      priceEgp: 5000,
      isNegotiable: true,
      hasDelivery: false,
      condition: "NeedsMaintenance",
      defectDescription: "short",
    });
    expect(missingDefect.success).toBe(false);

    const validDefect = schema.safeParse({
      categoryId: "cat-fridges",
      districtId: "dist-smouha",
      title: "Samsung 450L Fridge",
      description: "Clean refrigerator used for two years in great condition.",
      priceEgp: 5000,
      isNegotiable: true,
      hasDelivery: false,
      condition: "NeedsMaintenance",
      defectDescription: "Compressor needs servicing and door seal replaced.",
    });
    expect(validDefect.success).toBe(true);
  });
});
