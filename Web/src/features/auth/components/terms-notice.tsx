"use client";

import Link from "next/link";
import { useI18n } from "@/hooks/use-i18n";

const LINK = "inline-block py-3 font-medium text-primary underline";

/** "By creating an account you accept…" (R55): a line, not a checkbox. */
export function TermsNotice() {
  const { t } = useI18n();
  return (
    <p className="text-center text-xs text-muted-foreground">
      {t("terms.noticeLead")}{" "}
      <Link href="/terms" className={LINK}>
        {t("terms.noticeTerms")}
      </Link>{" "}
      {t("terms.noticeAnd")}{" "}
      <Link href="/privacy" className={LINK}>
        {t("terms.noticePrivacy")}
      </Link>
      .
    </p>
  );
}
