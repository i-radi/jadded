import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FavoritesView, PublicListingGridSkeleton } from "@/features/listings";
import { getSessionUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Favorites",
};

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
