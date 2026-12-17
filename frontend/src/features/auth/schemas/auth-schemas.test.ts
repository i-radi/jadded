import { describe, expect, it } from "vitest";
import {
  loginSchema,
  registerSchema,
} from "@/features/auth/schemas/auth-schemas";

describe("auth schemas", () => {
  it("validates valid login credentials", () => {
    const result = loginSchema.safeParse({
      email: "dev@example.com",
      password: "Password1",
    });
    expect(result.success).toBe(true);
  });

  it("rejects mismatched password confirmation on registration", () => {
    const result = registerSchema.safeParse({
      fullName: "Jane Doe",
      email: "jane@example.com",
      password: "Password1",
      confirmPassword: "Password2",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["confirmPassword"]);
    }
  });
});
