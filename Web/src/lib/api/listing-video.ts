import { apiClient } from "@/lib/api/http-client";

/** `GET /listings/{id}/video`: a signed URL that lives for a few minutes (R67). */
export interface ListingVideoUrl {
  url: string;
  expiresAt: string;
  contentType: string;
}

export async function getListingVideo(
  listingId: string
): Promise<ListingVideoUrl> {
  const video = await apiClient.get<ListingVideoUrl>(
    `/listings/${encodeURIComponent(listingId)}/video`
  );
  // The local storage provider (development) answers with an API-relative path.
  return video.url.startsWith("/api/") && !video.url.startsWith("/api/proxy/")
    ? { ...video, url: `/api/proxy/${video.url.slice("/api/".length)}` }
    : video;
}
