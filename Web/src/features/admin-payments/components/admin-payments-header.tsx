"use client";

import Link from "next/link";
import { ArrowRight, Wallet } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";

export function AdminPaymentsHeader() {
  const { t } = useI18n();

  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Wallet className="size-5" />
        </span>
        <div className="text-start">
          <h1 className="text-2xl font-bold tracking-tight">
            {t("adminPayments.pageTitle")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("adminPayments.pageSubtitle")}
          </p>
        </div>
      </div>
      <Link
        href="/admin"
        className={buttonVariants({ variant: "outline", size: "sm" })}
      >
        <ArrowRight className="size-4 rtl:rotate-180" />
        <span>{t("admin.backToDashboard")}</span>
      </Link>
    </div>
  );
}
