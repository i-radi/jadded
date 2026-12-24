import { describe, expect, it } from "vitest";
import { createTranslator } from "@/lib/i18n";
import {
  createWhatsAppOtpSchema,
  resolveResendSeconds,
  sanitizeOtpInput,
} from "@/features/phone-verification/schemas/otp-schema";

const schema = createWhatsAppOtpSchema(createTranslator("en"));

describe("WhatsApp OTP schema", () => {
  it("accepts exactly 6 digits", () => {
    expect(schema.safeParse({ code: "123456" }).success).toBe(true);
  });

  it("rejects empty, short, long and non-numeric codes", () => {
    for (const code of ["", "12345", "1234567", "12a456", "١٢٣٤٥٦"]) {
      expect(schema.safeParse({ code }).success, code).toBe(false);
    }
  });
});

describe("sanitizeOtpInput", () => {
  it("strips non-digits and caps at 6 characters", () => {
    expect(sanitizeOtpInput("12 34-56")).toBe("123456");
    expect(sanitizeOtpInput("123456789")).toBe("123456");
    expect(sanitizeOtpInput("abc")).toBe("");
  });
});

describe("resolveResendSeconds", () => {
  it("uses a positive API value and falls back to 60 seconds", () => {
    expect(resolveResendSeconds(45)).toBe(45);
    expect(resolveResendSeconds(12.2)).toBe(13);
    expect(resolveResendSeconds(0)).toBe(60);
    expect(resolveResendSeconds(undefined)).toBe(60);
    expect(resolveResendSeconds(Number.NaN)).toBe(60);
  });
});
