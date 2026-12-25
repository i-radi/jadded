/** Checks run before a listing video is uploaded (STORY-038). The API re-checks all of them. */

export const VIDEO_ACCEPT =
  "video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm";

const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];
const VIDEO_EXTENSION = /\.(mp4|mov|webm)$/i;
const METADATA_TIMEOUT_MS = 8_000;

export type VideoFileProblem = "type" | "size" | "duration";

export interface VideoLimits {
  maxSeconds: number;
  maxMb: number;
}

/** Seconds, or `null` when this browser cannot tell (the server then decides). */
export function readVideoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    let settled = false;
    const finish = (seconds: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.removeAttribute("src");
      URL.revokeObjectURL(url);
      resolve(seconds);
    };
    const timer = setTimeout(() => finish(null), METADATA_TIMEOUT_MS);
    video.preload = "metadata";
    video.onloadedmetadata = () =>
      finish(
        Number.isFinite(video.duration) && video.duration > 0
          ? video.duration
          : null
      );
    video.onerror = () => finish(null);
    video.src = url;
  });
}

export async function checkVideoFile(
  file: File,
  limits: VideoLimits,
  readDuration: (file: File) => Promise<number | null> = readVideoDuration
): Promise<VideoFileProblem | null> {
  const known = file.type
    ? VIDEO_TYPES.includes(file.type)
    : VIDEO_EXTENSION.test(file.name);
  if (!known) return "type";
  if (file.size > limits.maxMb * 1024 * 1024) return "size";
  const seconds = await readDuration(file);
  // Same half-second tolerance as the API.
  if (seconds !== null && seconds > limits.maxSeconds + 0.5) return "duration";
  return null;
}
