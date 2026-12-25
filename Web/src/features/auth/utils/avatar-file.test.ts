import { describe, expect, it } from "vitest";
import { validateAvatarFile } from "@/features/auth/utils/avatar-file";

describe("validateAvatarFile", () => {
  it("accepts any picture, including large ones that get compressed", () => {
    expect(validateAvatarFile({ type: "image/jpeg", size: 1 })).toBeNull();
    expect(validateAvatarFile({ type: "image/heic", size: 12_000_000 })).toBeNull();
  });

  it("rejects non-images, empty files and files over the sanity cap", () => {
    expect(validateAvatarFile({ type: "application/pdf", size: 10 })).toBe(
      "err.imageNotImage"
    );
    expect(validateAvatarFile({ type: "image/png", size: 0 })).toBe(
      "err.imageUnreadable"
    );
    expect(validateAvatarFile({ type: "image/png", size: 41 * 1024 * 1024 })).toBe(
      "err.imageTooLarge"
    );
  });
});
