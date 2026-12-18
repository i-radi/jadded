import { describe, expect, it } from "vitest";
import {
  completeProfileSchema,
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
