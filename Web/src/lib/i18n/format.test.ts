import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatNumber } from "@/lib/i18n/format";

const ARABIC_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/;

describe("format (R56)", () => {
  it.each(["ar", "en"] as const)("uses Western digits in %s", (lang) => {
    const text = [
      formatNumber(1234567.5, lang),
      formatDate("2026-12-25T10:00:00Z", lang),
      formatDateTime("2026-12-25T10:00:00Z", lang),
    ].join(" ");

    expect(text).not.toMatch(ARABIC_DIGITS);
    expect(formatNumber(1234567, lang)).toMatch(/^1\D234\D567$/);
  });

  it("shows the Cairo day", () => {
    // 23:30 UTC is already the next day in Cairo.
    expect(formatDate("2026-12-24T23:30:00Z", "en")).toContain("25");
  });

  it("returns nothing for an unreadable date", () => {
    expect(formatDate("not a date", "ar")).toBe("");
  });
});
