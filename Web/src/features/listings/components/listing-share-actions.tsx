"use client";

import { useState } from "react";
import { Check, Link2, MessageCircle, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";
import {
  buildListingPath,
  buildWhatsAppShareUrl,
  formatPriceEgp,
} from "@/features/listings/utils/discovery-utils";

interface ListingShareActionsProps {
  listingId: string;
  title: string;
  priceEgp: number;
}

/**
 * Share control (STORY-029): native share sheet when the browser has one,
 * otherwise copy-link, plus a direct WhatsApp share link. The shared URL is
 * always the public Web URL `/listings/{id}`, which carries OpenGraph tags.
 */
export function ListingShareActions({
  listingId,
  title,
  priceEgp,
}: ListingShareActionsProps) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  const getShareUrl = () =>
    `${window.location.origin}${buildListingPath(listingId)}`;
  const shareText = `${title} — ${formatPriceEgp(priceEgp)} ${t("adminCategories.egp")}`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(getShareUrl());
      setCopied(true);
      toast.success(t("share.linkCopied"));
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t("share.copyFailed"));
    }
  };

  const handleShare = async () => {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title,
          text: shareText,
          url: getShareUrl(),
        });
      } catch (error) {
        // The visitor closed the share sheet: nothing to report.
        if (error instanceof DOMException && error.name === "AbortError") return;
        await copyLink();
      }
      return;
    }
    await copyLink();
  };

  const handleWhatsAppShare = () => {
    window.open(
      buildWhatsAppShareUrl(shareText, getShareUrl()),
      "_blank",
      "noopener,noreferrer"
    );
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" onClick={handleShare}>
        <Share2 className="size-4" aria-hidden="true" />
        {t("share.share")}
      </Button>
      <Button variant="outline" onClick={handleWhatsAppShare}>
        <MessageCircle className="size-4 text-success" aria-hidden="true" />
        {t("share.whatsapp")}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        onClick={copyLink}
        aria-label={t("share.copyLink")}
        title={t("share.copyLink")}
      >
        {copied ? (
          <Check className="size-4 text-success" aria-hidden="true" />
        ) : (
          <Link2 className="size-4" aria-hidden="true" />
        )}
      </Button>
    </div>
  );
}
