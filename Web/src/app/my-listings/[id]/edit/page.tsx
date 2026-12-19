import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EditListingClient } from "@/features/listings";
import { getSessionUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Edit Listing",
};

async function EditListingGuard({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSessionUser();
  const { id } = await params;
  if (!user) {
    redirect(`/login?redirect=/my-listings/${id}/edit`);
  }

  return <EditListingClient listingId={id} />;
}

export default function EditListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="container mx-auto max-w-3xl px-4 py-8">
      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-xl border border-border bg-muted/40" />
        }
      >
        <EditListingGuard params={params} />
      </Suspense>
    </div>
  );
}
