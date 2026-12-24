import { describe, expect, it } from "vitest";
import {
  completeProfileSchema,
  changePasswordSchema,
  resetPasswordSchema,
  loginSchema,
  registerSchema,
  verifyEmailSchema,
} from "@/features/auth/schemas/auth-schemas";

describe("auth schemas", () => {
  it("validates valid login credentials", () => {
    const result = loginSchema.safeParse({
      email: "dev@jadded.eg",
      password: "Password1",
    });
    expect(result.success).toBe(true);
  });

  it("rejects mismatched password confirmation on registration", () => {
    const result = registerSchema.safeParse({
      fullName: "Jane Doe",
      email: "jane@jadded.eg",
      phoneNumber: "01012345678",
      accountType: "Individual",
      password: "Password1",
      confirmPassword: "Password2",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["confirmPassword"]);
    }
  });

  it("rejects invalid Egyptian phone and Merchant without showroomName", () => {
    const badPhone = registerSchema.safeParse({
      fullName: "Ali Seller",
      email: "ali@jadded.eg",
      phoneNumber: "12345",
      accountType: "Individual",
      password: "Password1",
      confirmPassword: "Password1",
    });
    expect(badPhone.success).toBe(false);

    const missingShowroom = registerSchema.safeParse({
      fullName: "Ali Store",
      email: "store@jadded.eg",
      phoneNumber: "01012345678",
      accountType: "Merchant",
      password: "Password1",
      confirmPassword: "Password1",
    });
    expect(missingShowroom.success).toBe(false);
  });

  it("validates 6-digit numeric email OTP code and rejects invalid codes", () => {
    expect(
      verifyEmailSchema.safeParse({
        email: "buyer@jadded.eg",
        code: "123456",
      }).success
    ).toBe(true);

    expect(
      verifyEmailSchema.safeParse({
        email: "buyer@jadded.eg",
        code: "12345",
      }).success
    ).toBe(false);

    expect(
      verifyEmailSchema.safeParse({
        email: "buyer@jadded.eg",
        code: "12ab56",
      }).success
    ).toBe(false);
  });

  it("validates completeProfileSchema for Individual and Merchant accounts", () => {
    expect(
      completeProfileSchema.safeParse({
        fullName: "Nour El-Din",
        phoneNumber: "01012345678",
        accountType: "Individual",
      }).success
    ).toBe(true);

    expect(
      completeProfileSchema.safeParse({
        fullName: "Nour El-Din",
        phoneNumber: "12345",
        accountType: "Individual",
      }).success
    ).toBe(false);

    expect(
      completeProfileSchema.safeParse({
        fullName: "Maadi Store",
        phoneNumber: "01012345678",
        accountType: "Merchant",
      }).success
    ).toBe(false);

    expect(
      completeProfileSchema.safeParse({
        fullName: "Maadi Store",
        phoneNumber: "01012345678",
        accountType: "Merchant",
        showroomName: "Maadi Home",
      }).success
    ).toBe(true);
  });
});

describe("password rule (register, reset, change)", () => {
  const reset = { email: "a@jadded.eg", code: "123456" };
  const attempt = (newPassword: string, confirmPassword = newPassword) => [
    resetPasswordSchema.safeParse({ ...reset, newPassword, confirmPassword }),
    changePasswordSchema.safeParse({
      currentPassword: "old",
      newPassword,
      confirmPassword,
    }),
  ];

  it.each(["Ab1", "alllower1", "NoDigitsHere", `A1${"a".repeat(127)}`])(
    "rejects %s",
    (password) => {
      for (const result of attempt(password)) {
        expect(result.success).toBe(false);
      }
    }
  );

  it.each(["Abcdefg1", `A1${"a".repeat(126)}`])("accepts %s", (password) => {
    for (const result of attempt(password)) {
      expect(result.success).toBe(true);
    }
  });

  it("flags a confirmation mismatch on confirmPassword", () => {
    for (const result of attempt("Abcdefg1", "Abcdefg2")) {
      expect(result.error?.issues[0]?.path).toEqual(["confirmPassword"]);
    }
  });
});
