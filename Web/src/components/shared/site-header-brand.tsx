"use client";

import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { brandConfig } from "@/config/brand";
import { useI18n } from "@/hooks/use-i18n";

export function SiteHeaderBrand() {
  const { lang, t } = useI18n();

  return (
    <Link
      href="/"
      className="flex min-h-11 min-w-0 items-center gap-2.5 whitespace-nowrap text-base font-bold tracking-tight text-foreground"
    >
      <span className="flex size-9 items-center justify-center rounded-xl border border-border bg-card shadow-xs shrink-0">
        {brandConfig.logo.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={brandConfig.logo.imageUrl}
            alt={brandConfig.logo.alt}
            className="size-7 object-contain"
          />
        ) : (
          <ShoppingBag className="size-4 text-primary" />
        )}
      </span>
      <span className="flex items-baseline gap-1.5">
        <span className="text-foreground">{t("brand.name")}</span>
        <span className="hidden text-xs font-medium text-muted-foreground sm:inline">
          {lang === "ar" ? brandConfig.name : t("brand.arabicName")}
        </span>
      </span>
    </Link>
  );
}
