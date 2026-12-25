import { Suspense } from "react";
import type { Metadata } from "next";
import { HomeHero } from "@/components/shared/home-hero";
import { ListingsFeed, PublicListingGridSkeleton } from "@/features/listings";
import { getDefaultHomeFeed } from "@/features/listings/api/seo-server";
import { brandConfig } from "@/config/brand";
import { getSessionUser } from "@/lib/auth/session";
import { createTranslator } from "@/lib/i18n";
import { getPageLang } from "@/lib/i18n/server";
import { pageMetadata } from "@/lib/seo/metadata";

/** Filtered and searched variants of `/` all canonicalise to `/` (STORY-059). */
export async function generateMetadata(): Promise<Metadata> {
  const lang = await getPageLang();
  const t = createTranslator(lang);
  const siteName = t("brand.arabicName");
  return pageMetadata({
    title:
      lang === "ar"
        ? `${siteName} | ${brandConfig.name}`
        : `${brandConfig.name} | ${siteName}`,
    description: t("brand.description"),
    path: "/",
    lang,
    keepDefaultTitle: true,
  });
}

/**
 * Guests can browse the feed; the session only decides whether the heart
 * toggle acts immediately or sends the visitor to sign in first.
 */
async function DiscoveryFeed() {
  // Cookies first: nothing below may run while the page is prerendered.
  const user = await getSessionUser();
  const initial = await getDefaultHomeFeed(await getPageLang());
  return <ListingsFeed isAuthenticated={Boolean(user)} initial={initial} />;
}

export default function HomePage() {
  return (
    <div className="container mx-auto space-y-10 px-4 py-10">
      <HomeHero />

      <Suspense fallback={<PublicListingGridSkeleton />}>
        <DiscoveryFeed />
      </Suspense>
    </div>
  );
}
