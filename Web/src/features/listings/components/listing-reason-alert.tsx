"use client";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { useI18n } from "@/hooks/use-i18n";
import {
  getListingReason,
  type ListingReasonInput,
} from "@/features/listings/utils/listing-reason";

interface ListingReasonAlertProps {
  listing: ListingReasonInput;
  className?: string;
}

/** Tells the seller why a listing is rejected or paused. */
export function ListingReasonAlert({ listing, className }: ListingReasonAlertProps) {
  const { t } = useI18n();
  const reason = getListingReason(listing);
  if (!reason) return null;

  return (
    <Alert variant={reason.tone} className={className}>
      <AlertDescription className="space-y-1 text-[length:inherit] break-words">
        {reason.titleKey ? (
          <p className="font-semibold">{t(reason.titleKey)}</p>
        ) : null}
        {reason.note ? (
          <p>
            <strong>{t("listings.revisionNoteLabel")}</strong>{" "}
            <span>{reason.note}</span>
          </p>
        ) : null}
        {reason.nextKey ? <p>{t(reason.nextKey)}</p> : null}
      </AlertDescription>
    </Alert>
  );
}
