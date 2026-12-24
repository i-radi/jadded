"use client";

import { useState } from "react";
import { Loader2, MessageCircle, Phone, ShieldAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";
import {
  getContactRevealErrorMessage,
  redirectToLogin,
  useRevealContact,
} from "@/features/listings/hooks/use-discovery";
import {
  isWhatsAppUrl,
  toTelHref,
} from "@/features/listings/utils/discovery-utils";
import type {
  ContactChannel,
  ContactRevealResponse,
} from "@/features/listings/types";

interface ListingContactCardProps {
  listingId: string;
  isAuthenticated: boolean;
}

/**
 * Safety tip banner + auth-gated Call / WhatsApp buttons (STORY-024).
 * The phone number is never in the detail payload: it only arrives from
 * `contact-reveal`, which is rate limited and counts the click server-side.
 */
export function ListingContactCard({
  listingId,
  isAuthenticated,
}: ListingContactCardProps) {
  const { lang, t } = useI18n();
  const revealMutation = useRevealContact(listingId);
  const [revealed, setRevealed] = useState<ContactRevealResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const pendingChannel = revealMutation.isPending
    ? revealMutation.variables
    : null;

  const handleReveal = async (channel: ContactChannel) => {
    setErrorMsg(null);
    if (!isAuthenticated) {
      redirectToLogin();
      return;
    }

    // Open the tab inside the click gesture so popup blockers allow it, then
    // point it at WhatsApp once the API answers.
    const popup = channel === "whatsapp" ? window.open("", "_blank") : null;

    try {
      const result = await revealMutation.mutateAsync(channel);
      setRevealed(result);
      if (channel === "whatsapp" && isWhatsAppUrl(result.whatsAppUrl)) {
        if (popup) {
          popup.opener = null;
          popup.location.href = result.whatsAppUrl;
        } else {
          window.location.assign(result.whatsAppUrl);
        }
      } else {
        popup?.close();
      }
    } catch (error) {
      popup?.close();
      const message = getContactRevealErrorMessage(error, t, lang);
      if (message === null) {
        redirectToLogin();
        return;
      }
      setErrorMsg(message);
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4 text-start shadow-xs">
      <Alert variant="warning" className="flex items-start gap-2.5">
        <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <AlertDescription className="font-medium opacity-100">
          {t("listingDetail.safetyTip")}
        </AlertDescription>
      </Alert>

      {errorMsg ? (
        <Alert variant="destructive">
          <AlertDescription>{errorMsg}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2">
        {revealed ? (
          <a
            href={toTelHref(revealed.phoneNumber)}
            className={buttonVariants({ size: "lg" })}
          >
            <Phone className="size-4" aria-hidden="true" />
            <span dir="ltr">{revealed.phoneNumber}</span>
          </a>
        ) : (
          <Button
            size="lg"
            disabled={revealMutation.isPending}
            onClick={() => handleReveal("phone")}
          >
            {pendingChannel === "phone" ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Phone className="size-4" aria-hidden="true" />
            )}
            {t("listingDetail.callBtn")}
          </Button>
        )}

        <Button
          size="lg"
          variant="outline"
          className="border-success/50 text-success hover:bg-success/10 hover:text-success"
          disabled={revealMutation.isPending}
          onClick={() => handleReveal("whatsapp")}
        >
          {pendingChannel === "whatsapp" ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <MessageCircle className="size-4" aria-hidden="true" />
          )}
          {t("listingDetail.whatsappBtn")}
        </Button>
      </div>

      <p className="text-xs text-muted-foreground">
        {isAuthenticated
          ? t("listingDetail.contactHintMember")
          : t("listingDetail.contactHintGuest")}
      </p>
    </div>
  );
}
