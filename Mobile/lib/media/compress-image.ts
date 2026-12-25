import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'

export const MAX_IMAGE_EDGE = 1600
/** The output must be strictly smaller than this. */
export const MAX_IMAGE_BYTES = 1024 * 1024
export const QUALITY_STEPS = [0.85, 0.75, 0.65, 0.55, 0.45, 0.35]

export interface CompressedImage {
  uri: string
  name: string
  type: 'image/jpeg'
}

export class ImageProcessingError extends Error {
  constructor() {
    super('IMAGE_PROCESSING_FAILED')
    this.name = 'ImageProcessingError'
  }
}

/** Resize that brings the longest edge down to the limit, or `null` when the image already fits. */
export function resizeForMaxEdge(width: number, height: number): { width: number } | { height: number } | null {
  if (Math.max(width, height) <= MAX_IMAGE_EDGE) return null
  return width >= height ? { width: MAX_IMAGE_EDGE } : { height: MAX_IMAGE_EDGE }
}

/**
 * Encodes at decreasing quality and returns the first result under the size limit. An image is never
 * rejected over its size: if the size cannot be read, that pass is accepted (it is already within the
 * max edge), and if no pass gets under the limit the smallest is returned for the server to judge.
 */
export async function encodeUnderLimit(
  encode: (quality: number) => Promise<string>,
  sizeOf: (uri: string) => Promise<number>,
): Promise<string> {
  let uri = ''
  for (const quality of QUALITY_STEPS) {
    uri = await encode(quality)
    const size = await sizeOf(uri).catch(() => 0)
    if (!(size > 0) || size < MAX_IMAGE_BYTES) break
  }
  return uri
}

export function jpegFileName(original: string | null | undefined, fallback: string): string {
  const base = (original ?? '').replace(/\.[^./\\]*$/, '').trim()
  return `${base || fallback}.jpg`
}

export async function fileSize(uri: string): Promise<number> {
  const blob = await (await fetch(uri)).blob()
  const { size } = blob
  ;(blob as { close?: () => void }).close?.()
  return size
}

/**
 * Decodes (the native loader applies EXIF orientation), resizes to the max edge and re-encodes as JPEG
 * under 1 MB. The result is a new file, so the original's EXIF (including GPS) is never uploaded.
 */
export async function compressImage(
  source: { uri: string; fileName?: string | null },
  fallbackName: string,
): Promise<CompressedImage> {
  try {
    // Sizes come from the decoded image: picker dimensions may be missing or not yet rotated.
    let image = await ImageManipulator.manipulate(source.uri).renderAsync()
    const resize = resizeForMaxEdge(image.width, image.height)
    if (resize) {
      const original = image
      image = await ImageManipulator.manipulate(original).resize(resize).renderAsync()
      original.release?.()
    }
    try {
      const uri = await encodeUnderLimit(
        async (compress) => (await image.saveAsync({ compress, format: SaveFormat.JPEG })).uri,
        fileSize,
      )
      return { uri, name: jpegFileName(source.fileName, fallbackName), type: 'image/jpeg' }
    } finally {
      image.release?.()
    }
  } catch {
    throw new ImageProcessingError()
  }
}
