"use client";

import { useRouter } from "next/navigation";
import { ErrorState } from "@/components/shared/error-state";
import { ListingForm } from "@/features/listings/components/listing-form";
import {
  useManagedListing,
  useResubmitListing,
  useUpdateListing,
} from "@/features/listings/hooks/use-listings";

interface EditListingClientProps {
  listingId: string;
}

export function EditListingClient({ listingId }: EditListingClientProps) {
  const router = useRouter();
  const { data: listing, isLoading, isError, refetch } =
    useManagedListing(listingId);
  const updateMutation = useUpdateListing();
  const resubmitMutation = useResubmitListing();

  if (isLoading) {
    return (
      <div className="h-96 animate-pulse rounded-xl border border-border bg-muted/40" />
    );
  }

  if (isError || !listing) {
    return <ErrorState onRetry={() => refetch()} />;
  }

  return (
    <ListingForm
      mode="edit"
      initialListing={listing}
      isSubmittingEdit={
        updateMutation.isPending || resubmitMutation.isPending
      }
      onSubmitEdit={async (payload, resubmitAfterSave) => {
        await updateMutation.mutateAsync({ id: listing.id, payload });
        if (resubmitAfterSave) {
          await resubmitMutation.mutateAsync(listing.id);
        }
        router.push("/my-listings");
        router.refresh();
      }}
    />
  );
}
