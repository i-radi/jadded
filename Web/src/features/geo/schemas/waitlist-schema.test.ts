import { describe, expect, it } from "vitest";
import { createTranslator } from "@/lib/i18n";
import { createWaitlistSchema } from "@/features/geo/schemas/waitlist-schema";

describe("geo waitlist schema", () => {
  const t = createTranslator("en");
  const schema = createWaitlistSchema(t);

  it("requires at least a valid phone number or email", () => {
    expect(schema.safeParse({ phoneNumber: "", email: "" }).success).toBe(false);
    expect(
      schema.safeParse({ phoneNumber: "01012345678", email: "" }).success
    ).toBe(true);
    expect(
      schema.safeParse({ phoneNumber: "", email: "buyer@jadded.eg" }).success
    ).toBe(true);
  });

  it("rejects invalid Egyptian mobile numbers or invalid emails", () => {
    expect(
      schema.safeParse({ phoneNumber: "12345", email: "" }).success
    ).toBe(false);
    expect(
      schema.safeParse({ phoneNumber: "", email: "not-an-email" }).success
    ).toBe(false);
  });
});
