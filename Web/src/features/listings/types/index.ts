export interface UploadedListingMedia {
  storageKey: string;
  url: string;
  contentType: string;
  sizeBytes: number;
}

export interface ListingPhotoItem {
  storageKey: string;
  url: string;
  contentType: string;
  sizeBytes: number;
  sortOrder: number;
  isCover: boolean;
}

export interface UploadListingMediaResponse {
  files: UploadedListingMedia[];
}
