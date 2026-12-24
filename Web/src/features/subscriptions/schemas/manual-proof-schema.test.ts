import { describe, expect, it } from "vitest";
import { createTranslator } from "@/lib/i18n";
import { createManualProofSchema } from "@/features/subscriptions/schemas/manual-proof-schema";

const schema = createManualProofSchema(createTranslator("en"));

const valid = {
  method: "InstaPay",
  referenceNumber: "  IPN-123  ",
  screenshotStorageKey: "payment-proofs/u/abc.png",
  screenshotUrl: "/api/x/abc.png",
};

describe("manual proof schema", () => {
  it("accepts a complete proof and trims the reference", () => {
    const result = schema.safeParse(valid);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.referenceNumber).toBe("IPN-123");
  });

  it("requires a reference number", () => {
    const result = schema.safeParse({ ...valid, referenceNumber: "   " });
    expect(result.success).toBe(false);
  });

  it("limits the reference to 64 characters", () => {
    expect(schema.safeParse({ ...valid, referenceNumber: "9".repeat(64) }).success).toBe(true);
    expect(schema.safeParse({ ...valid, referenceNumber: "9".repeat(65) }).success).toBe(false);
  });

  it("requires an uploaded screenshot", () => {
    const result = schema.safeParse({ ...valid, screenshotStorageKey: "" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["screenshotStorageKey"]);
    }
  });

  it("accepts only InstaPay or VodafoneCash", () => {
    expect(schema.safeParse({ ...valid, method: "VodafoneCash" }).success).toBe(true);
    expect(schema.safeParse({ ...valid, method: "BankWire" }).success).toBe(false);
  });
});
