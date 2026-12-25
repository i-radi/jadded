import { describe, expect, it } from "vitest";
import { getNameInitials } from "@/lib/utils/initials";

describe("getNameInitials", () => {
  it("uses the first letters of the first and last word", () => {
    expect(getNameInitials("ahmed mohamed ali")).toBe("AA");
    expect(getNameInitials("  Sara  ")).toBe("S");
    expect(getNameInitials("أحمد محمود")).toBe("أم");
  });

  it("returns an empty string for a missing name", () => {
    expect(getNameInitials("")).toBe("");
    expect(getNameInitials("   ")).toBe("");
    expect(getNameInitials(null)).toBe("");
  });
});
