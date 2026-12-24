"use client";

import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useI18n } from "@/hooks/use-i18n";

const EFFECTS = [
  "deleteInfo.effectListings",
  "deleteInfo.effectFiles",
  "deleteInfo.effectData",
  "deleteInfo.effectSessions",
] as const;

/** Public explanation of account deletion (required by the app stores). */
export function DeleteAccountInfo() {
  const { t } = useI18n();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">{t("deleteInfo.title")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm leading-7 text-muted-foreground">
        <p>{t("deleteInfo.intro")}</p>
        <p>{t("deleteInfo.proof")}</p>
        <ul className="list-disc space-y-1 ps-5">
          {EFFECTS.map((key) => (
            <li key={key}>{t(key)}</li>
          ))}
        </ul>
        <div className="pt-2">
          <Link
            href="/account"
            className={buttonVariants({
              className: "h-auto min-h-11 whitespace-normal text-center",
            })}
          >
            {t("deleteInfo.cta")}
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
