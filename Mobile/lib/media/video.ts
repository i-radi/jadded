import { Platform } from 'react-native'
import { isExpoGo } from '@/lib/utils/expo-go'

export const DEFAULT_VIDEO_MAX_SECONDS = 30
export const DEFAULT_VIDEO_MAX_MB = 25
/** About 10 MB for 30 seconds. */
export const VIDEO_BITRATE = 2_500_000
export const VIDEO_MAX_EDGE = 1280

/** Compression and playback need native modules that Expo Go and the web build do not have. */
export function isVideoSupported(): boolean {
  return Platform.OS !== 'web' && !isExpoGo()
}

/** The server allows half a second over the limit; a missing length is left for it to judge. */
export function isVideoTooLong(durationMs: number | null | undefined, maxSeconds: number): boolean {
  return typeof durationMs === 'number' && durationMs > (maxSeconds + 0.5) * 1000
}

/** Re-encodes to H.264 MP4 on the device and resolves with the new file's address. */
export async function compressVideo(uri: string, onProgress?: (fraction: number) => void): Promise<string> {
  // Loaded lazily: merely importing the library fails where its native module is missing.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Video } = require('react-native-compressor') as typeof import('react-native-compressor')
  const output = await Video.compress(
    uri,
    {
      compressionMethod: 'manual',
      maxSize: VIDEO_MAX_EDGE,
      bitrate: VIDEO_BITRATE,
      // Small files are re-encoded too, so what is uploaded is always H.264 MP4.
      minimumFileSizeForCompress: 0,
    },
    onProgress,
  )
  return output.startsWith('/') ? `file://${output}` : output
}
