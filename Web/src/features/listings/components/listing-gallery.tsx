"use client";

import { ThumbnailImage } from "@/components/shared/thumbnail-image";
import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImageOff } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useI18n } from "@/hooks/use-i18n";
import { resolveListingMediaUrl } from "@/features/listings/api/listings-api";
import { sortListingPhotos } from "@/features/listings/utils/discovery-utils";
import type { PublicListingPhoto } from "@/features/listings/types";

interface ListingGalleryProps {
  photos: PublicListingPhoto[];
  title: string;
}

/**
 * Swipeable photo gallery built on native scroll-snap (works with touch,
 * trackpad and keyboard, in both RTL and LTR) plus arrows and thumbnails.
 */
export function ListingGallery({ photos, title }: ListingGalleryProps) {
  const { t } = useI18n();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const sorted = sortListingPhotos(photos);

  if (sorted.length === 0) {
    return (
      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-xl border border-border bg-muted text-sm text-muted-foreground">
        <ImageOff className="size-8" aria-hidden="true" />
        <span>{t("listingDetail.noPhotos")}</span>
      </div>
    );
  }

  const goTo = (index: number) => {
    const clamped = Math.min(sorted.length - 1, Math.max(0, index));
    const slide = trackRef.current?.children.item(clamped);
    slide?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "start",
    });
    setActiveIndex(clamped);
  };

  const handleScroll = () => {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    // scrollLeft is negative in RTL; the absolute offset is direction-agnostic.
    const index = Math.round(Math.abs(track.scrollLeft) / track.clientWidth);
    if (index !== activeIndex) {
      setActiveIndex(Math.min(sorted.length - 1, Math.max(0, index)));
    }
  };

  const counter = t("listingDetail.photoCounter")
    .replace("{current}", String(activeIndex + 1))
    .replace("{total}", String(sorted.length));

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-xl border border-border bg-muted">
        <div
          ref={trackRef}
          onScroll={handleScroll}
          tabIndex={0}
          role="group"
          aria-roledescription="carousel"
          aria-label={t("listingDetail.galleryLabel")}
          className="flex aspect-[4/3] w-full snap-x snap-mandatory overflow-x-auto scroll-smooth [scrollbar-width:none] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset [&::-webkit-scrollbar]:hidden"
        >
          {sorted.map((photo, index) => (
            <div
              key={photo.id}
              className="flex size-full shrink-0 snap-start items-center justify-center"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- Dynamic R2/proxy listing image */}
              <img
                src={resolveListingMediaUrl(photo.url)}
                alt={`${title} — ${index + 1}`}
                loading={index === 0 ? "eager" : "lazy"}
                className="size-full object-contain"
              />
            </div>
          ))}
        </div>

        {sorted.length > 1 ? (
          <>
            <button
              type="button"
              onClick={() => goTo(activeIndex - 1)}
              disabled={activeIndex === 0}
              aria-label={t("listingDetail.prevPhoto")}
              className="absolute start-2 top-1/2 flex size-9 max-md:size-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-background/90 text-foreground shadow-xs backdrop-blur-xs transition-opacity hover:bg-background disabled:opacity-40"
            >
              <ChevronLeft className="size-5 rtl:rotate-180" />
            </button>
            <button
              type="button"
              onClick={() => goTo(activeIndex + 1)}
              disabled={activeIndex === sorted.length - 1}
              aria-label={t("listingDetail.nextPhoto")}
              className="absolute end-2 top-1/2 flex size-9 max-md:size-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-background/90 text-foreground shadow-xs backdrop-blur-xs transition-opacity hover:bg-background disabled:opacity-40"
            >
              <ChevronRight className="size-5 rtl:rotate-180" />
            </button>
            <span
              dir="ltr"
              className="absolute end-2 bottom-2 rounded-full bg-background/90 px-2 py-0.5 text-xs font-medium text-foreground shadow-xs"
              aria-live="polite"
            >
              {counter}
            </span>
          </>
        ) : null}
      </div>

      {sorted.length > 1 ? (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {sorted.map((photo, index) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => goTo(index)}
              aria-label={t("listingDetail.photoCounter")
                .replace("{current}", String(index + 1))
                .replace("{total}", String(sorted.length))}
              aria-current={index === activeIndex}
              className={cn(
                "size-16 shrink-0 overflow-hidden rounded-md border-2 bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                index === activeIndex
                  ? "border-primary"
                  : "border-transparent opacity-70 hover:opacity-100"
              )}
            >
              <ThumbnailImage
                thumbnailSrc={
                  photo.thumbnailUrl
                    ? resolveListingMediaUrl(photo.thumbnailUrl)
                    : null
                }
                src={resolveListingMediaUrl(photo.url)}
                alt=""
                className="size-full object-cover"
              />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
