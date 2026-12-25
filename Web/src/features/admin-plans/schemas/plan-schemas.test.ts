import { describe, expect, it } from "vitest";
import { createTranslator } from "@/lib/i18n";
import {
  createFeatureFlagsSchema,
  createPlanSchema,
  toFeatureFlagsFormValues,
  toFeatureFlagsPayload,
  toPlanFormValues,
  toPlanPayload,
} from "@/features/admin-plans/schemas/plan-schemas";
import {
  isoToLocalInput,
  localInputToIso,
} from "@/features/admin-plans/utils/datetime-local";
import type { AdminPlan } from "@/features/admin-plans/types";

const t = createTranslator("en");

const paidPlan: AdminPlan = {
  id: "p1",
  code: "tawdeeb",
  nameAr: "توضيب",
  nameEn: "Tawdeeb",
  maxActiveListings: 10,
  listingDurationDays: 45,
  monthlyPriceEgp: 99,
  priorityWeight: 1,
  featuredBoostsPerMonth: 1,
  isActive: true,
};

describe("plan schema", () => {
  const schema = createPlanSchema(t, { isStarter: false });

  it("round-trips a limited plan through the form", () => {
    const values = toPlanFormValues(paidPlan);
    expect(schema.safeParse(values).success).toBe(true);
    expect(toPlanPayload(values)).toEqual({
      nameAr: "توضيب",
      nameEn: "Tawdeeb",
      maxActiveListings: 10,
      listingDurationDays: 45,
      monthlyPriceEgp: 99,
      priorityWeight: 1,
      featuredBoostsPerMonth: 1,
      isActive: true,
    });
  });

  it("maps unlimited listings to null and ignores the empty limit", () => {
    const values = toPlanFormValues({ ...paidPlan, maxActiveListings: null });
    expect(values.unlimitedListings).toBe(true);
    expect(schema.safeParse(values).success).toBe(true);
    expect(toPlanPayload(values).maxActiveListings).toBeNull();
  });

  it("requires a limit of at least 1 when not unlimited", () => {
    const base = toPlanFormValues(paidPlan);
    for (const maxActiveListings of ["", "0", "-2", "1.5", "abc"]) {
      const result = schema.safeParse({ ...base, maxActiveListings });
      expect(result.success, maxActiveListings).toBe(false);
    }
  });

  it("rejects NaN, negative and fractional numeric fields", () => {
    const base = toPlanFormValues(paidPlan);
    expect(schema.safeParse({ ...base, listingDurationDays: Number.NaN }).success).toBe(false);
    expect(schema.safeParse({ ...base, listingDurationDays: 0 }).success).toBe(false);
    expect(schema.safeParse({ ...base, monthlyPriceEgp: -1 }).success).toBe(false);
    expect(schema.safeParse({ ...base, priorityWeight: 1.5 }).success).toBe(false);
    expect(schema.safeParse({ ...base, monthlyPriceEgp: 99.5 }).success).toBe(true);
  });

  it("protects the starter plan from deactivation or a price above 0", () => {
    const starterSchema = createPlanSchema(t, { isStarter: true });
    const starter = toPlanFormValues({
      ...paidPlan,
      code: "starter",
      monthlyPriceEgp: 0,
    });
    expect(starterSchema.safeParse(starter).success).toBe(true);

    const deactivated = starterSchema.safeParse({ ...starter, isActive: false });
    expect(deactivated.success).toBe(false);
    if (!deactivated.success) {
      expect(deactivated.error.issues[0]?.path).toEqual(["isActive"]);
    }

    const priced = starterSchema.safeParse({ ...starter, monthlyPriceEgp: 10 });
    expect(priced.success).toBe(false);
    if (!priced.success) {
      expect(priced.error.issues[0]?.path).toEqual(["monthlyPriceEgp"]);
    }
  });
});

describe("feature flags schema", () => {
  const schema = createFeatureFlagsSchema(t);
  const base = {
    launchPromoEnabled: true,
    launchPromoPlanCode: "home_refresh",
    launchPromoEndsAt: "",
    singleBoostPriceEgp: 50,
    requireWhatsAppOtpOnFirstListing: false,
    paidPlansEnabled: false,
    individualsOnlyDefault: false,
    freeLimitIndividual: 5,
    freeLimitMerchant: 3,
    freeDurationDays: 30,
    videoMaxSeconds: 30,
    videoMaxMb: 25,
    minVersionIos: "",
    minVersionAndroid: "",
    storeUrlIos: "",
    storeUrlAndroid: "",
  };

  it.each(["1", "1.2", "10.20.300", ""])("accepts app version %j", (version) => {
    expect(schema.safeParse({ ...base, minVersionIos: version }).success).toBe(true);
  });

  it.each(["1.2.3.4", "v1.0", "1.", "1000"])("rejects app version %j", (version) => {
    expect(schema.safeParse({ ...base, minVersionAndroid: version }).success).toBe(false);
  });

  it("wants https store links and sends an empty value to clear", () => {
    expect(schema.safeParse({ ...base, storeUrlIos: "http://apps.apple.com/x" }).success).toBe(false);
    expect(schema.safeParse({ ...base, storeUrlAndroid: "play.google.com" }).success).toBe(false);
    expect(schema.safeParse({ ...base, storeUrlIos: "https://apps.apple.com/x" }).success).toBe(true);
    expect(toFeatureFlagsPayload(base)).toMatchObject({ minVersionIos: "", storeUrlAndroid: "" });
  });

  it("accepts an enabled promo on a paid plan with no end date", () => {
    expect(schema.safeParse(base).success).toBe(true);
    expect(toFeatureFlagsPayload(base).launchPromoEndsAt).toBeNull();
  });

  it("requires a non-starter plan when the promo is enabled", () => {
    expect(schema.safeParse({ ...base, launchPromoPlanCode: "" }).success).toBe(false);
    expect(schema.safeParse({ ...base, launchPromoPlanCode: "starter" }).success).toBe(false);
  });

  it("does not require a plan when the promo is disabled", () => {
    expect(
      schema.safeParse({ ...base, launchPromoEnabled: false, launchPromoPlanCode: "" }).success
    ).toBe(true);
  });

  it("rejects an invalid end date and a negative boost price", () => {
    expect(schema.safeParse({ ...base, launchPromoEndsAt: "not-a-date" }).success).toBe(false);
    expect(schema.safeParse({ ...base, singleBoostPriceEgp: -5 }).success).toBe(false);
  });

  it("bounds the free limits to 1-100 and the duration to 1-365 days", () => {
    expect(schema.safeParse({ ...base, freeLimitIndividual: 0 }).success).toBe(false);
    expect(schema.safeParse({ ...base, freeLimitMerchant: 101 }).success).toBe(false);
    expect(schema.safeParse({ ...base, freeDurationDays: 366 }).success).toBe(false);
    expect(schema.safeParse({ ...base, freeDurationDays: 365 }).success).toBe(true);
  });

  it("round-trips the end date between ISO and the datetime-local input", () => {
    const iso = "2027-01-31T21:59:00.000Z";
    const formValues = toFeatureFlagsFormValues({
      launchPromoEnabled: true,
      launchPromoPlanCode: "home_refresh",
      launchPromoEndsAt: iso,
      singleBoostPriceEgp: 50,
      requireWhatsAppOtpOnFirstListing: true,
      paidPlansEnabled: true,
      individualsOnlyDefault: true,
      freeLimitIndividual: 5,
      freeLimitMerchant: 3,
      freeDurationDays: 30,
    });
    expect(formValues.launchPromoEndsAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(toFeatureFlagsPayload(formValues).launchPromoEndsAt).toBe(iso);
  });
});

describe("datetime-local helpers", () => {
  it("handles empty and invalid values", () => {
    expect(isoToLocalInput(null)).toBe("");
    expect(isoToLocalInput("garbage")).toBe("");
    expect(localInputToIso("")).toBeNull();
    expect(localInputToIso("garbage")).toBeNull();
  });
});

describe("video limits (STORY-038)", () => {
  const schema = createFeatureFlagsSchema(t);

  it("defaults and bounds the two settings", () => {
    const base = toFeatureFlagsFormValues({
      launchPromoEnabled: false,
      launchPromoPlanCode: "",
      launchPromoEndsAt: null,
      singleBoostPriceEgp: 50,
      requireWhatsAppOtpOnFirstListing: false,
      paidPlansEnabled: false,
      individualsOnlyDefault: false,
      freeLimitIndividual: 5,
      freeLimitMerchant: 3,
      freeDurationDays: 30,
    });
    expect(base).toMatchObject({ videoMaxSeconds: 30, videoMaxMb: 25 });
    for (const bad of [
      { videoMaxSeconds: 4 },
      { videoMaxSeconds: 61 },
      { videoMaxMb: 0 },
      { videoMaxMb: 26 },
    ]) {
      expect(schema.safeParse({ ...base, ...bad }).success).toBe(false);
    }
    expect(schema.safeParse(base).success).toBe(true);
  });
});
