"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useI18n } from "@/hooks/use-i18n";

const WARNINGS = [
  "accountSwitch.warnBadge",
  "accountSwitch.warnLimit",
  "accountSwitch.warnRanking",
  "accountSwitch.warnOneWay",
] as const;

/** Shown before an individual becomes a merchant, which they cannot undo. */
export function MerchantSwitchDialog({
  onConfirm,
  onCancel,
}: {
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="merchant-switch-title"
    >
      <Card className="max-h-full w-full max-w-md overflow-y-auto border-border shadow-lg">
        <CardHeader>
          <CardTitle
            id="merchant-switch-title"
            className="flex items-center gap-2 text-start"
          >
            <AlertTriangle className="size-5 text-warning" />
            <span>{t("accountSwitch.title")}</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-2 ps-5 text-start text-sm">
            {WARNINGS.map((key) => (
              <li key={key}>{t(key)}</li>
            ))}
          </ul>
        </CardContent>
        <CardFooter className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            {t("account.cancel")}
          </Button>
          <Button type="button" onClick={onConfirm}>
            {t("accountSwitch.confirm")}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
