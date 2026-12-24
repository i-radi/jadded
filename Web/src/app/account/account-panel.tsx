"use client";

import { AccountSettingsPanel } from "@/features/auth/components/account-settings-panel";
import { WhatsAppOtpModal } from "@/features/phone-verification";

/** Composes the account panel with the WhatsApp phone-verification dialog. */
export function AccountPanel() {
  return (
    <AccountSettingsPanel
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
