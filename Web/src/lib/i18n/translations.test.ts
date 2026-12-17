import { describe, expect, it } from "vitest";
import { ar, en } from "@/lib/i18n";

describe("Web i18n EN/AR parity", () => {
  it("keeps identical translation keys between en and ar", () => {
    const enKeys = Object.keys(en).sort();
    const arKeys = Object.keys(ar).sort();
    expect(arKeys).toEqual(enKeys);
  });

  it("has non-empty translations in both languages", () => {
    for (const [key, value] of Object.entries(ar)) {
      expect(value.trim().length, `Empty AR translation for ${key}`).toBeGreaterThan(0);
    }
    for (const [key, value] of Object.entries(en)) {
      expect(value.trim().length, `Empty EN translation for ${key}`).toBeGreaterThan(0);
    }
  });
});
