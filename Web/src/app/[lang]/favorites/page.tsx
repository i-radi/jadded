import { Suspense } from "react";
import { redirect } from "next/navigation";
import { FavoritesView, PublicListingGridSkeleton } from "@/features/listings";
import { getSessionUser } from "@/lib/auth/session";
import { titleMetadata } from "@/lib/i18n/server";

export const generateMetadata = titleMetadata("page.favorites");

async function FavoritesGuard() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?redirect=/favorites");
  }

  return <FavoritesView />;
}

export default function FavoritesPage() {
  return (
    <div className="container mx-auto px-4 py-8">
      <Suspense fallback={<PublicListingGridSkeleton count={4} />}>
        <FavoritesGuard />
      </Suspense>
    </div>
  );
}
