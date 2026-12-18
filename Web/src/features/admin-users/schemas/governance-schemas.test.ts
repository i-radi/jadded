import { describe, expect, it } from "vitest";
import { createTranslator } from "@/lib/i18n";
import {
  createBanUserSchema,
  createUnbanUserSchema,
  createUpdateRoleSchema,
} from "@/features/admin-users/schemas/governance-schemas";

describe("admin user governance schemas", () => {
  const t = createTranslator("en");

  it("enforces mandatory 5-500 char ban reason", () => {
    const schema = createBanUserSchema(t);
    expect(schema.safeParse({ reason: "abc" }).success).toBe(false);
    expect(schema.safeParse({ reason: "Repeated spam listings" }).success).toBe(
      true
    );
    expect(schema.safeParse({ reason: "x".repeat(501) }).success).toBe(false);
  });

  it("validates optional unban note and role reason", () => {
    const unbanSchema = createUnbanUserSchema(t);
    const roleSchema = createUpdateRoleSchema(t);

    expect(unbanSchema.safeParse({ note: "" }).success).toBe(true);
    expect(unbanSchema.safeParse({ note: "x".repeat(501) }).success).toBe(false);
    expect(roleSchema.safeParse({ reason: "Promoted to moderator" }).success).toBe(
      true
    );
  });
});
