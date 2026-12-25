import type { WebTranslationKey } from "@/lib/i18n";

/** Sanity cap on the file the visitor picks; the upload itself is far smaller. */
export const MAX_IMAGE_INPUT_BYTES = 40 * 1024 * 1024;
export const MAX_IMAGE_EDGE = 1600;
/** The uploaded JPEG is strictly smaller than this. */
export const MAX_IMAGE_OUTPUT_BYTES = 1_000_000;
export const JPEG_QUALITIES = [0.85, 0.75, 0.65, 0.55, 0.45] as const;
/** Extra downscaling steps, used only if the lowest quality is still too big. */
const DOWNSCALE_STEPS = [1, 0.8, 0.64, 0.5] as const;

export type ImageErrorCode = "notImage" | "tooLarge" | "unreadable" | "failed";

export class ImageProcessingError extends Error {
  constructor(readonly code: ImageErrorCode) {
    super(code);
    this.name = "ImageProcessingError";
  }
}

const ERROR_KEYS: Record<ImageErrorCode, WebTranslationKey> = {
  notImage: "err.imageNotImage",
  tooLarge: "err.imageTooLarge",
  unreadable: "err.imageUnreadable",
  failed: "err.imageFailed",
};

export function toImageErrorKey(error: unknown): WebTranslationKey {
  return ERROR_KEYS[error instanceof ImageProcessingError ? error.code : "failed"];
}

/**
 * Pre-check before decoding. An empty MIME type is allowed through (some
 * systems report none for HEIC); decoding decides then.
 */
export function checkImageInput(
  file: Pick<File, "type" | "size">
): ImageErrorCode | null {
  if (file.type && !file.type.startsWith("image/")) return "notImage";
  if (file.size === 0) return "unreadable";
  if (file.size > MAX_IMAGE_INPUT_BYTES) return "tooLarge";
  return null;
}

export interface Dimensions {
  width: number;
  height: number;
}

/** Scales down (never up) so the longest edge is at most `maxEdge`. */
export function fitWithin(
  { width, height }: Dimensions,
  maxEdge: number
): Dimensions {
  const ratio = Math.min(1, maxEdge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

/** Steps quality (then size) down until the encoded JPEG fits the limit. */
export async function encodeUnderLimit(
  source: Dimensions,
  encode: (size: Dimensions, quality: number) => Promise<Blob>,
  maxBytes: number = MAX_IMAGE_OUTPUT_BYTES
): Promise<Blob> {
  const base = fitWithin(source, MAX_IMAGE_EDGE);
  const longest = Math.max(base.width, base.height);
  for (const step of DOWNSCALE_STEPS) {
    const size = fitWithin(base, Math.round(longest * step));
    for (const quality of JPEG_QUALITIES) {
      const blob = await encode(size, quality);
      if (blob.size < maxBytes) return blob;
    }
  }
  throw new ImageProcessingError("failed");
}

interface DecodedImage extends Dimensions {
  source: CanvasImageSource;
  release: () => void;
}

function decodeWithImageElement(file: Blob): Promise<DecodedImage> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () =>
      resolve({
        source: image,
        width: image.naturalWidth,
        height: image.naturalHeight,
        release: () => URL.revokeObjectURL(url),
      });
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new ImageProcessingError("unreadable"));
    };
    image.src = url;
  });
}

/** Both paths apply the EXIF orientation. */
async function decodeImage(file: Blob): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: "from-image",
      });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => bitmap.close(),
      };
    } catch {
      // Fall through: the <img> decoder accepts a few more formats.
    }
  }
  return decodeWithImageElement(file);
}

function encodeJpeg(
  source: CanvasImageSource,
  { width, height }: Dimensions,
  quality: number
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return Promise.reject(new ImageProcessingError("failed"));
  // JPEG has no transparency: paint a white backdrop first.
  context.fillStyle = "white";
  context.fillRect(0, 0, width, height);
  context.drawImage(source, 0, 0, width, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new ImageProcessingError("failed")),
      "image/jpeg",
      quality
    );
  });
}

/**
 * Re-encodes a picked photo as a JPEG under 1 MB with a longest edge of at
 * most 1600 px. Canvas output carries no EXIF, so GPS data is never uploaded.
 */
export async function compressImage(file: File): Promise<File> {
  const problem = checkImageInput(file);
  if (problem) throw new ImageProcessingError(problem);

  const image = await decodeImage(file);
  try {
    if (image.width === 0 || image.height === 0) {
      throw new ImageProcessingError("unreadable");
    }
    const blob = await encodeUnderLimit(image, (size, quality) =>
      encodeJpeg(image.source, size, quality)
    );
    const baseName = file.name.replace(/\.[^.]*$/, "") || "photo";
    return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
  } catch (error) {
    if (error instanceof ImageProcessingError) throw error;
    throw new ImageProcessingError("failed");
  } finally {
    image.release();
  }
}
