import { describe, expect, it } from "vitest";
import {
  AVATAR_MAX_FILE_SIZE_BYTES,
  validateAvatarFile,
} from "@/features/auth/utils/avatar-file";

describe("validateAvatarFile", () => {
  it("accepts JPEG, PNG and WebP up to 5 MB", () => {
    expect(validateAvatarFile({ type: "image/jpeg", size: 1 })).toBeNull();
    expect(validateAvatarFile({ type: "image/png", size: 1024 })).toBeNull();
    expect(
      validateAvatarFile({ type: "image/webp", size: AVATAR_MAX_FILE_SIZE_BYTES })
    ).toBeNull();
  });

  it("rejects other types and empty files", () => {
    expect(validateAvatarFile({ type: "image/gif", size: 10 })).toBe(
      "err.invalidFileType"
    );
    expect(validateAvatarFile({ type: "application/pdf", size: 10 })).toBe(
      "err.invalidFileType"
    );
    expect(validateAvatarFile({ type: "image/png", size: 0 })).toBe(
      "err.invalidFileType"
    );
  });

  it("rejects files above 5 MB", () => {
    expect(
      validateAvatarFile({
        type: "image/png",
        size: AVATAR_MAX_FILE_SIZE_BYTES + 1,
      })
    ).toBe("err.fileTooLarge");
  });
});
