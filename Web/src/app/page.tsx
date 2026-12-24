import { Suspense } from "react";
import { HomeHero } from "@/components/shared/home-hero";
import { ListingsFeed, PublicListingGridSkeleton } from "@/features/listings";
import { getSessionUser } from "@/lib/auth/session";

/**
 * Guests can browse the feed; the session only decides whether the heart
 * toggle acts immediately or sends the visitor to sign in first.
 */
async function DiscoveryFeed() {
  const user = await getSessionUser();
  return <ListingsFeed isAuthenticated={Boolean(user)} />;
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
