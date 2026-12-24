"use client";

import { ListingForm } from "@/features/listings";
import { WhatsAppOtpModal } from "@/features/phone-verification";

interface SellListingFormProps {
  phoneNumber: string | null;
}

/**
 * Composes the create-listing form with the WhatsApp OTP dialog: when the API
 * answers PHONE_VERIFICATION_REQUIRED the dialog opens and, once the phone is
 * verified, the form retries the submit.
 */
export function SellListingForm({ phoneNumber }: SellListingFormProps) {
  return (
    <ListingForm
      mode="create"
      renderPhoneVerification={({ onVerified, onClose }) => (
        <WhatsAppOtpModal
          phoneNumber={phoneNumber}
          onVerified={onVerified}
          onClose={onClose}
        />
      )}
    />
  );
}
