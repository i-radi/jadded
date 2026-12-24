import { describe, expect, it } from "vitest";
import {
  createSetListingLimitSchema,
  maxLimitDate,
  toDateInputValue,
  toLimitUntil,
} from "@/features/admin-users/schemas/listing-limit-schemas";

const DAY_MS = 24 * 60 * 60 * 1000;
const schema = createSetListingLimitSchema((key) => key);
const valid = () => ({ limit: "10", until: maxLimitDate(), reason: "Trusted seller" });

describe("set listing limit", () => {
  it("accepts 1 to 50 and a date from today to 365 days ahead", () => {
    expect(schema.safeParse(valid()).success).toBe(true);
    const today = toDateInputValue(new Date());
    expect(schema.safeParse({ ...valid(), limit: "50", until: today }).success).toBe(true);
  });

  it.each([
    { limit: "0" },
    { limit: "51" },
    { limit: "2.5" },
    { until: "" },
    { until: toDateInputValue(new Date(Date.now() - DAY_MS)) },
    { until: toDateInputValue(new Date(Date.now() + 367 * DAY_MS)) },
    { reason: "abc" },
  ])("refuses %o", (patch) => {
    expect(schema.safeParse({ ...valid(), ...patch }).success).toBe(false);
  });

  it("never sends a date past the API ceiling", () => {
    const now = new Date("2026-12-25T08:00:00");
    const until = Date.parse(toLimitUntil(maxLimitDate(now), now));
    expect(until).toBeGreaterThan(now.getTime() + 364 * DAY_MS);
    expect(until).toBeLessThan(now.getTime() + 365 * DAY_MS);
  });
});
