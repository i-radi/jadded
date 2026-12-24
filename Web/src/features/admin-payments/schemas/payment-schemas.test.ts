import { describe, expect, it } from "vitest";
import { createTranslator } from "@/lib/i18n";
import {
  createApproveProofSchema,
  createPaymentSettingsSchema,
  createRejectProofSchema,
} from "@/features/admin-payments/schemas/payment-schemas";

const t = createTranslator("en");

describe("approve / reject proof schemas", () => {
  it("allows approving with an empty note", () => {
    expect(createApproveProofSchema(t).safeParse({ note: "" }).success).toBe(true);
  });

  it("requires a rejection reason of at least 3 characters", () => {
    const schema = createRejectProofSchema(t);
    expect(schema.safeParse({ reason: "" }).success).toBe(false);
    expect(schema.safeParse({ reason: "  a  " }).success).toBe(false);
    expect(schema.safeParse({ reason: "Amount does not match" }).success).toBe(true);
  });

  it("caps notes and reasons at 500 characters", () => {
    expect(createApproveProofSchema(t).safeParse({ note: "x".repeat(501) }).success).toBe(false);
    expect(createRejectProofSchema(t).safeParse({ reason: "x".repeat(501) }).success).toBe(false);
  });
});

describe("payment settings schema", () => {
  const schema = createPaymentSettingsSchema(t);
  const valid = {
    instaPayAddress: "jadded@instapay",
    instaPayBeneficiary: "Jadded",
    vodafoneCashNumber: "01000000000",
    manualReviewSlaTextAr: "خلال ٢–١٢ ساعة",
    manualReviewSlaTextEn: "Within 2–12 hours",
  };

  it("accepts full settings", () => {
    expect(schema.safeParse(valid).success).toBe(true);
  });

  it("allows empty receiver details (that hides the method)", () => {
    expect(
      schema.safeParse({
        ...valid,
        instaPayAddress: "",
        instaPayBeneficiary: "",
        vodafoneCashNumber: "",
      }).success
    ).toBe(true);
  });

  it("requires both SLA texts", () => {
    expect(schema.safeParse({ ...valid, manualReviewSlaTextAr: " " }).success).toBe(false);
    expect(schema.safeParse({ ...valid, manualReviewSlaTextEn: "" }).success).toBe(false);
  });
});
