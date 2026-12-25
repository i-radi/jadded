"use client";

import { EditProfileForm } from "@/features/auth/components/edit-profile-form";
import { WhatsAppOtpModal } from "@/features/phone-verification";

/** Composes the profile form with the WhatsApp phone-verification dialog. */
export function EditPanel() {
  return (
    <EditProfileForm
      renderPhoneVerification={({ phoneNumber, onVerified, onClose }) => (
        <WhatsAppOtpModal
          phoneNumber={phoneNumber}
          onVerified={onVerified}
          onClose={onClose}
        />
      )}
    />
  );
}
