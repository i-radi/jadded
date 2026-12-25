"use client";

import Link from "next/link";
import { LayoutGrid, Tags } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";
import { usePublicConfig } from "@/hooks/use-public-config";

/** Primary header navigation (public links). Account links live in AuthNavActions. */
export function SiteHeaderNav() {
  const { t } = useI18n();
  const { paidPlansEnabled } = usePublicConfig();

  return (
    <nav aria-label={t("nav.browse")} className="hidden lg:flex">
      <Link
        href="/"
        className={buttonVariants({ variant: "ghost", size: "sm" })}
      >
        <LayoutGrid className="size-4" aria-hidden="true" />
        <span className="group-has-data-signed-in/header:sr-only group-has-data-signed-in/header:2xl:not-sr-only">{t("nav.browse")}</span>
      </Link>
      {paidPlansEnabled ? (
        <Link
          href="/pricing"
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          <Tags className="size-4" aria-hidden="true" />
          <span className="group-has-data-signed-in/header:sr-only group-has-data-signed-in/header:2xl:not-sr-only">{t("nav.pricing")}</span>
        </Link>
      ) : null}
    </nav>
  );
}
