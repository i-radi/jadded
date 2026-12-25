import type { WebTranslationKey } from "@/lib/i18n";
import {
  ImageProcessingError,
  checkImageInput,
  toImageErrorKey,
} from "@/lib/images/compress-image";

/** Any picture: it is converted to a small JPEG before upload. */
export const AVATAR_ACCEPT_ATTRIBUTE = "image/*";

/** Translation key of the problem with a picked file, or `null` when fine. */
export function validateAvatarFile(
  file: Pick<File, "type" | "size">
): WebTranslationKey | null {
  const problem = checkImageInput(file);
  return problem ? toImageErrorKey(new ImageProcessingError(problem)) : null;
}
