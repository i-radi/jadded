"use client";

import { useI18n } from "@/hooks/use-i18n";

export function AccountHeading() {
  const { t } = useI18n();
  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">
        {t("account.pageTitle")}
      </h1>
      <p className="text-sm text-muted-foreground">
        {t("account.pageSubtitle")}
      </p>
    </div>
  );
}
