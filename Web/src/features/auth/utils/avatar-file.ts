import type { WebTranslationKey } from "@/lib/i18n";

export const AVATAR_MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
export const AVATAR_ACCEPTED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const AVATAR_ACCEPT_ATTRIBUTE = AVATAR_ACCEPTED_MIME_TYPES.join(",");

/**
 * Client-side pre-check mirroring the API rules (JPEG/PNG/WebP, 1 byte..5 MB).
 * Returns the translation key of the problem, or `null` when the file is fine.
 */
export function validateAvatarFile(
  file: Pick<File, "type" | "size">
): WebTranslationKey | null {
  if (!AVATAR_ACCEPTED_MIME_TYPES.includes(file.type) || file.size === 0) {
    return "err.invalidFileType";
  }
  if (file.size > AVATAR_MAX_FILE_SIZE_BYTES) {
    return "err.fileTooLarge";
  }
  return null;
}
