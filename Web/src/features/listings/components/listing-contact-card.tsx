"use client";

import { useState } from "react";
import { Loader2, MessageCircle, Phone, ShieldAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";
import { track } from "@/lib/analytics";
import { cn } from "@/lib/utils/cn";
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
  /** Reported with the Contact event. */
  categoryId?: string;
  isAuthenticated: boolean;
}

/**
 * Safety tip banner + auth-gated Call / WhatsApp buttons (STORY-024).
 * The phone number is never in the detail payload: it only arrives from
 * `contact-reveal`, which is rate limited and counts the click server-side.
 * Below `lg` the same actions (and state) are also pinned to the bottom.
 */
export function ListingContactCard({
  listingId,
  categoryId,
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
      track({ name: "contact", listingId, channel, category: categoryId });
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

  const renderCall = (label: string, className?: string) =>
    revealed ? (
      <a
        href={toTelHref(revealed.phoneNumber)}
        className={cn(buttonVariants({ size: "lg" }), "px-3", className)}
      >
        <Phone className="size-4" aria-hidden="true" />
        <span dir="ltr">{revealed.phoneNumber}</span>
      </a>
    ) : (
      <Button
        size="lg"
        className={className}
        disabled={revealMutation.isPending}
        onClick={() => handleReveal("phone")}
      >
        {pendingChannel === "phone" ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <Phone className="size-4" aria-hidden="true" />
        )}
        {label}
      </Button>
    );

  const renderWhatsApp = (label: string, className?: string) => (
    <Button
      size="lg"
      variant="outline"
      className={cn(
        "border-success/50 text-success hover:bg-success/10 hover:text-success",
        className
      )}
      disabled={revealMutation.isPending}
      onClick={() => handleReveal("whatsapp")}
    >
      {pendingChannel === "whatsapp" ? (
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      ) : (
        <MessageCircle className="size-4" aria-hidden="true" />
      )}
      {label}
    </Button>
  );

  return (
    <div
      data-clarity-mask="true"
      className="space-y-3 rounded-xl border border-border bg-card p-4 text-start shadow-xs"
    >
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

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        {renderCall(t("listingDetail.callBtn"))}
        {renderWhatsApp(t("listingDetail.whatsappBtn"))}
      </div>

      <p className="text-xs text-muted-foreground">
        {isAuthenticated
          ? t("listingDetail.contactHintMember")
          : t("listingDetail.contactHintGuest")}
      </p>

      {/* globals.css reads `data-sticky-contact` to pad the page under the bar. */}
      <div
        data-sticky-contact={errorMsg ? "error" : "idle"}
        role="group"
        aria-label={t("listingDetail.contactBarLabel")}
        className="fixed inset-x-0 bottom-(--bottom-banner-height) z-30 border-t border-border bg-background/95 px-[max(1rem,env(safe-area-inset-left),env(safe-area-inset-right))] pt-3 pb-[calc(0.75rem+max(0px,env(safe-area-inset-bottom)-var(--bottom-banner-height)))] backdrop-blur-md lg:hidden"
      >
        {errorMsg ? (
          <p className="mb-2 line-clamp-2 text-xs text-destructive">{errorMsg}</p>
        ) : null}
        <div className="flex gap-2">
          {renderCall(t("listingDetail.stickyCall"), "min-w-0 flex-1 px-2 text-sm")}
          {renderWhatsApp(t("listingDetail.stickyWhatsapp"), "min-w-0 flex-1 px-2 text-sm")}
        </div>
      </div>
    </div>
  );
}
