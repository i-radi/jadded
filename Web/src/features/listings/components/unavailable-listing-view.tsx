"use client";

import Link from "next/link";
import { ThumbnailImage } from "@/components/shared/thumbnail-image";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";
import { landingPath } from "@/lib/seo/landing-paths";
import { resolveListingMediaUrl } from "@/features/listings/api/listings-api";
import { PublicListingCard } from "@/features/listings/components/public-listing-card";
import type { UnavailableListing } from "@/features/listings/types/seo";

/** A sold or expired listing someone followed a link to (R59). */
export function UnavailableListingView({
  listing,
  isAuthenticated,
}: {
  listing: UnavailableListing;
  isAuthenticated: boolean;
}) {
  const { lang, t } = useI18n();
  const category = lang === "ar" ? listing.categoryNameAr : listing.categoryNameEn;
  const district = lang === "ar" ? listing.districtNameAr : listing.districtNameEn;
  const cover = listing.coverThumbnailUrl
    ? resolveListingMediaUrl(listing.coverThumbnailUrl)
    : null;

  return (
    <div className="space-y-8 text-start">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        {cover ? (
          <ThumbnailImage
            src={cover}
            alt={listing.title}
            className="aspect-[4/3] w-full rounded-xl border border-border object-cover opacity-70 sm:w-56"
          />
        ) : null}
        <div className="space-y-2">
          <Badge variant="secondary">
            {t(
              listing.state === "sold"
                ? "seo.soldBadge"
                : "seo.expiredBadge"
            )}
          </Badge>
          <h1 className="text-2xl font-bold break-words">
            {t(
              listing.state === "sold" ? "seo.soldTitle" : "seo.expiredTitle"
            )}
          </h1>
          <p className="break-words">{listing.title}</p>
          <p className="text-sm text-muted-foreground">
            {[category, district].filter(Boolean).join(" · ")}
          </p>
          <Link
            href={
              listing.categorySlug
                ? landingPath({ category: listing.categorySlug })
                : "/"
            }
            className={buttonVariants({ className: "min-h-11" })}
          >
            {t("seo.browseMore")}
          </Link>
        </div>
      </div>

      {listing.similar.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">{t("seo.similar")}</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {listing.similar.map((item) => (
              <PublicListingCard
                key={item.id}
                listing={item}
                isAuthenticated={isAuthenticated}
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
