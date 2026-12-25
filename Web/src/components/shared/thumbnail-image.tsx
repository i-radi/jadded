"use client";

import { useState, type ComponentProps } from "react";

type ThumbnailImageProps = Omit<ComponentProps<"img">, "src"> & {
  /** The API's 640 px copy; older photos have none. */
  thumbnailSrc?: string | null;
  src: string;
  alt: string;
};

/** The thumbnail when there is one, the full photo when there is not (or it fails). */
export function ThumbnailImage({
  thumbnailSrc,
  src,
  alt,
  ...props
}: ThumbnailImageProps) {
  const [failed, setFailed] = useState<string | null>(null);
  const useThumbnail = !!thumbnailSrc && failed !== thumbnailSrc;

  return (
    // eslint-disable-next-line @next/next/no-img-element -- Thumbnails come ready-made from R2 (R60)
    <img
      {...props}
      // An error before hydration fires no React event.
      ref={(image) => {
        if (useThumbnail && image?.complete && image.naturalWidth === 0) {
          if (image.getAttribute("src")) setFailed(thumbnailSrc);
        }
      }}
      src={useThumbnail ? thumbnailSrc : src}
      alt={alt}
      loading={props.loading ?? "lazy"}
      onError={() => {
        if (useThumbnail) setFailed(thumbnailSrc);
      }}
    />
  );
}
