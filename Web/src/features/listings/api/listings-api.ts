import { env } from "@/config/env";
import { apiClient } from "@/lib/api/http-client";
import type { UploadListingMediaResponse } from "@/features/listings/types";

export function resolveListingMediaUrl(url: string): string {
  if (url.startsWith("/api/") && !url.startsWith("/api/proxy/")) {
    return `/api/proxy/${url.slice("/api/".length)}`;
  }
  return url;
}

export async function uploadListingMedia(
  files: File[]
): Promise<UploadListingMediaResponse> {
  if (env.NEXT_PUBLIC_DEMO_MODE) {
    return {
      files: files.map((file) => ({
        storageKey: `demo/${crypto.randomUUID()}-${file.name}`,
        url: URL.createObjectURL(file),
        contentType: file.type || "image/jpeg",
        sizeBytes: file.size,
      })),
    };
  }

  const formData = new FormData();
  for (const file of files) {
    formData.append("files", file);
  }

  return apiClient.post<UploadListingMediaResponse>(
    "/listings/media",
    formData,
    { timeoutMs: 30_000 }
  );
}
