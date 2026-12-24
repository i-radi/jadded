import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { brandConfig } from "@/config/brand";
import {
  ListingDetailSkeleton,
  ListingDetailView,
  buildListingPath,
  formatPriceEgp,
  getConditionLabelKey,
  resolveListingMediaUrl,
  toAbsoluteUrl,
} from "@/features/listings";
import { getPublicListingForRequest } from "@/features/listings/api/discovery-server";
import { getSessionUser } from "@/lib/auth/session";
import { createTranslator } from "@/lib/i18n";
import { getSiteOrigin } from "@/lib/site-url";

interface ListingPageProps {
  params: Promise<{ id: string }>;
}

/**
 * OpenGraph / Twitter tags for shared listing links (STORY-029): cover photo,
 * title and EGP price, read server-side from the public detail endpoint.
 * The site default language is Arabic, so previews are rendered in Arabic.
 */
export async function generateMetadata({
  params,
}: ListingPageProps): Promise<Metadata> {
  const { id } = await params;
  const result = await getPublicListingForRequest(id);

  if (result.status !== "ok") {
    return {
      title: result.status === "not-found" ? "الإعلان غير موجود" : "إعلان",
      robots: { index: false, follow: false },
    };
  }

  const { listing } = result;
  const t = createTranslator("ar");
  const origin = await getSiteOrigin();
  const url = toAbsoluteUrl(buildListingPath(listing.id), origin);
  const price = `${formatPriceEgp(listing.priceEgp)} ${t("adminCategories.egp")}`;
  const cover =
    listing.photos.find((photo) => photo.isCover) ?? listing.photos[0];
  const imageUrl = cover
    ? toAbsoluteUrl(resolveListingMediaUrl(cover.url), origin)
    : undefined;
  const socialTitle = `${listing.title} — ${price}`;
  const description = [
    price,
    t(getConditionLabelKey(listing.condition)),
    `${listing.districtNameAr}، ${listing.governorateNameAr}`,
    listing.description.replace(/\s+/g, " ").trim().slice(0, 140),
  ]
    .filter(Boolean)
    .join(" · ");

  return {
    title: socialTitle,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      url,
      siteName: brandConfig.arabicName,
      locale: "ar_EG",
      title: socialTitle,
      description,
      images: imageUrl ? [{ url: imageUrl, alt: listing.title }] : undefined,
    },
    twitter: {
      card: imageUrl ? "summary_large_image" : "summary",
      title: socialTitle,
      description,
      images: imageUrl ? [imageUrl] : undefined,
    },
  };
}

async function ListingDetailLoader({ params }: ListingPageProps) {
  const { id } = await params;
  // Same cached call as generateMetadata: one upstream request (and one view
  // increment) per page open.
  const [result, user] = await Promise.all([
    getPublicListingForRequest(id),
    getSessionUser(),
  ]);

  if (result.status === "not-found") {
    notFound();
  }

  return (
    <ListingDetailView
      listingId={id}
      initialListing={result.status === "ok" ? result.listing : undefined}
      isAuthenticated={Boolean(user) || result.status === "needs-session"}
    />
  );
}

export default function ListingDetailPage({ params }: ListingPageProps) {
  return (
    <div className="container mx-auto px-4 py-8">
      <Suspense fallback={<ListingDetailSkeleton />}>
        <ListingDetailLoader params={params} />
      </Suspense>
    </div>
  );
}
