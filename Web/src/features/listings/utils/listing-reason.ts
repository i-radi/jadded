import type { WebTranslationKey } from "@/lib/i18n";
import type { ListingDetail } from "@/features/listings/types";

export type ListingReasonInput = Pick<
  ListingDetail,
  "status" | "moderationNote" | "rejectionSource" | "canResubmit"
>;

export interface ListingReason {
  tone: "destructive" | "warning";
  titleKey: WebTranslationKey | null;
  /** The admin's note, when it may be shown for this kind of decision. */
  note: string | null;
  nextKey: WebTranslationKey | null;
}

/** Why the seller's listing is not live, or `null` when there is nothing to say. */
export function getListingReason(
  listing: ListingReasonInput
): ListingReason | null {
  const note = listing.moderationNote?.trim() || null;

  if (listing.status === "NeedsRevision") {
    return note
      ? { tone: "destructive", titleKey: null, note, nextKey: null }
      : null;
  }
  if (listing.status === "SuspendedByReports") {
    return { tone: "warning", titleKey: "listings.reasonSuspended", note, nextKey: null };
  }
  if (listing.status !== "Rejected") return null;

  // Older responses have no source: only a resubmittable listing is known
  // to be a normal moderation rejection.
  const source =
    listing.rejectionSource ?? (listing.canResubmit ? "moderation" : null);
  const final = { tone: "destructive", nextKey: "listings.reasonFinal" } as const;

  switch (source) {
    case "moderation":
      return {
        tone: "destructive",
        titleKey: "listings.reasonModerationTitle",
        note,
        nextKey: "listings.reasonModerationNext",
      };
    case "takedown":
      return { ...final, titleKey: "listings.reasonTakedownTitle", note };
    case "reports":
      return { ...final, titleKey: "listings.reasonReportsTitle", note };
    case "ban":
      return { ...final, titleKey: "listings.reasonBanTitle", note: null };
    default:
      return { ...final, titleKey: "listings.reasonRejectedTitle", note: null };
  }
}
