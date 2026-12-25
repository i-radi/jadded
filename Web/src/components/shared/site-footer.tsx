"use client";

import Link from "next/link";
import { useI18n } from "@/hooks/use-i18n";
import { usePublicConfig } from "@/hooks/use-public-config";
import { isTrackingConfigured, openPrivacyChoices } from "@/lib/analytics";

export function SiteFooter() {
  const { t } = useI18n();
  const { paidPlansEnabled } = usePublicConfig();

  const footerItems = [
    { label: t("footer.home"), href: "/" },
    ...(paidPlansEnabled
      ? [{ label: t("nav.pricing"), href: "/pricing" }]
      : []),
    { label: t("footer.safety"), href: "/safety" },
    { label: t("footer.terms"), href: "/terms" },
    { label: t("footer.privacy"), href: "/privacy" },
    { label: t("footer.deleteAccount"), href: "/delete-account" },
  ];

  return (
    <footer className="border-t border-border bg-muted/30 py-6">
      <div className="container mx-auto flex flex-col items-center justify-between gap-3 px-4 text-xs text-muted-foreground sm:flex-row">
        <p className="font-medium text-foreground/80">
          {t("brand.name")} — {t("brand.tagline")}
        </p>
        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center justify-center gap-4"
        >
          {footerItems.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="transition-colors hover:text-primary"
            >
              {link.label}
            </Link>
          ))}
          {isTrackingConfigured() ? (
            <button
              type="button"
              onClick={openPrivacyChoices}
              className="cursor-pointer transition-colors hover:text-primary"
            >
              {t("footer.privacyChoices")}
            </button>
          ) : null}
        </nav>
      </div>
    </footer>
  );
}
