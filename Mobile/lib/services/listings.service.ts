import { API_BASE, callApi } from '@/lib/api/http'

export interface UploadedListingMedia {
  storageKey: string
  url: string
  contentType: string
  sizeBytes: number
}

export interface ListingPhotoItem {
  storageKey: string
  url: string
  contentType: string
  sizeBytes: number
  sortOrder: number
  isCover: boolean
}

export interface UploadListingMediaResponse {
  files: UploadedListingMedia[]
}

export interface UploadMediaAsset {
  uri: string
  name?: string
  type?: string
}

export function resolveListingMediaUrl(url: string): string {
  return url.startsWith('/') ? `${API_BASE}${url}` : url
}

export async function uploadListingMedia(assets: UploadMediaAsset[]): Promise<UploadListingMediaResponse> {
  const formData = new FormData()
  assets.forEach((asset, index) => {
    const filePayload = {
      uri: asset.uri,
      name: asset.name ?? `photo-${index + 1}.jpg`,
      type: asset.type ?? 'image/jpeg',
    }
    formData.append('files', filePayload as unknown as Blob)
  })

  return callApi<UploadListingMediaResponse>('/api/listings/media', {
    method: 'POST',
    body: formData,
    timeoutMs: 30_000,
  })
}
