import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  ListingDetailSkeleton,
  ListingDetailView,
  UnavailableListingView,
  buildListingPath,
  formatPriceEgp,
  getConditionLabelKey,
  resolveListingMediaUrl,
  toAbsoluteUrl,
} from "@/features/listings";
import { getPublicListingForRequest } from "@/features/listings/api/discovery-server";
import { getUnavailableListing } from "@/features/listings/api/seo-server";
import { getSessionUser } from "@/lib/auth/session";
import { createTranslator } from "@/lib/i18n";
import { getPageLang } from "@/lib/i18n/server";
import { buildProductJsonLd, serializeJsonLd } from "@/lib/seo/json-ld";
import { DEFAULT_OG_IMAGE } from "@/lib/seo/metadata";
import { redactPhones } from "@/lib/seo/redact-phones";
import { getSiteOrigin } from "@/lib/site-url";
import type { PublicListingDetail } from "@/features/listings";

interface ListingPageProps {
  params: Promise<{ id: string }>;
}

/**
 * OpenGraph / Twitter tags for shared listing links (STORY-029): cover photo,
 * title and EGP price, read server-side from the public detail endpoint, in the
 * language of the page.
 */
export async function generateMetadata({
  params,
}: ListingPageProps): Promise<Metadata> {
  const { id } = await params;
  const result = await getPublicListingForRequest(id);
  const lang = await getPageLang();
  const t = createTranslator(lang);

  if (result.status === "not-found") {
    const gone = await getUnavailableListing(id, lang);
    if (gone) {
      return {
        title: t(gone.state === "sold" ? "seo.soldTitle" : "seo.expiredTitle"),
        robots: { index: false, follow: true },
      };
    }
  }

  if (result.status !== "ok") {
    return {
      title:
        result.status === "not-found"
          ? t("meta.listingNotFound")
          : t("meta.listing"),
      robots: { index: false, follow: false },
    };
  }

  const { listing } = result;
  const origin = await getSiteOrigin();
  const url = toAbsoluteUrl(buildListingPath(listing.id), origin);
  const price = `${formatPriceEgp(listing.priceEgp)} ${t("adminCategories.egp")}`;
  const cover =
    listing.photos.find((photo) => photo.isCover) ?? listing.photos[0];
  const imageUrl = toAbsoluteUrl(
    cover
      ? resolveListingMediaUrl(cover.thumbnailUrl ?? cover.url)
      : DEFAULT_OG_IMAGE,
    origin
  );
  // Phone numbers typed into the text must not reach search results or previews.
  const title = redactPhones(listing.title);
  const socialTitle = `${title} — ${price}`;
  const description = [
    price,
    t(getConditionLabelKey(listing.condition)),
    lang === "ar"
      ? `${listing.districtNameAr}${t("common.listSeparator")} ${listing.governorateNameAr}`
      : `${listing.districtNameEn}, ${listing.governorateNameEn}`,
    redactPhones(listing.description.replace(/\s+/g, " ")).slice(0, 140),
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
      siteName: t("brand.arabicName"),
      locale: lang === "ar" ? "ar_EG" : "en_GB",
      title: socialTitle,
      description,
      images: [{ url: imageUrl, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      images: [imageUrl],
    },
  };
}

async function ProductJsonLd({ listing }: { listing: PublicListingDetail }) {
  const lang = await getPageLang();
  const origin = await getSiteOrigin();
  const data = buildProductJsonLd({
    url: toAbsoluteUrl(buildListingPath(listing.id), origin),
    title: listing.title,
    description: listing.description,
    priceEgp: listing.priceEgp,
    condition: listing.condition,
    category: lang === "ar" ? listing.categoryNameAr : listing.categoryNameEn,
    images: listing.photos.map((photo) =>
      toAbsoluteUrl(resolveListingMediaUrl(photo.url), origin)
    ),
  });

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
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
    const gone = await getUnavailableListing(id, await getPageLang());
    if (!gone) notFound();
    return (
      <UnavailableListingView listing={gone} isAuthenticated={Boolean(user)} />
    );
  }

  return (
    <>
      {result.status === "ok" ? (
        <ProductJsonLd listing={result.listing} />
      ) : null}
      <ListingDetailView
        listingId={id}
        initialListing={result.status === "ok" ? result.listing : undefined}
        isAuthenticated={Boolean(user) || result.status === "needs-session"}
      />
    </>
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
