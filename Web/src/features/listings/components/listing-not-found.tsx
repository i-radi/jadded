"use client";

import Link from "next/link";
import { SearchX } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";

export function ListingNotFound() {
  const { t } = useI18n();

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center px-4 text-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <SearchX className="size-7" aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-2xl font-bold tracking-tight">
        {t("listingDetail.notFoundTitle")}
      </h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        {t("listingDetail.notFoundDesc")}
      </p>
      <Link href="/" className={buttonVariants({ className: "mt-6" })}>
        {t("listingDetail.backToFeed")}
      </Link>
    </div>
  );
}
