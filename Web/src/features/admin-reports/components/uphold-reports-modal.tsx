"use client";

import { useState } from "react";
import { Loader2, ShieldAlert, X } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/hooks/use-i18n";
import type { AdminReportSummary } from "@/features/admin-reports/types";

interface UpholdReportsModalProps {
  report: AdminReportSummary;
  isPending: boolean;
  onClose: () => void;
  onConfirm: (options: {
    note: string;
    banSeller: boolean;
    reclassifyMerchant: boolean;
  }) => Promise<void>;
}

export function UpholdReportsModal({
  report,
  isPending,
  onClose,
  onConfirm,
}: UpholdReportsModalProps) {
  const { t } = useI18n();
  const [note, setNote] = useState("");
  const [banSeller, setBanSeller] = useState(false);
  const [reclassifyMerchant, setReclassifyMerchant] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = note.trim();
    if (trimmed.length < 5) {
      setErrorMsg(t("val.moderationNoteMin"));
      return;
    }
    setErrorMsg(null);
    await onConfirm({ note: trimmed, banSeller, reclassifyMerchant });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="uphold-modal-title"
    >
      <Card className="max-h-full w-full max-w-md overflow-y-auto overscroll-contain border-border shadow-lg">
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
          <div className="space-y-1 text-start">
            <CardTitle
              id="uphold-modal-title"
              className="flex items-center gap-2 text-destructive"
            >
              <ShieldAlert className="size-5" />
              <span>{t("adminReports.upholdTitle")}</span>
            </CardTitle>
            <CardDescription>
              {report.listingTitle} — {t("adminReports.upholdDesc")}
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label={t("account.cancel")}
          >
            <X className="size-4" />
          </Button>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4 text-start">
            {errorMsg ? (
              <Alert variant="destructive">
                <AlertDescription>{errorMsg}</AlertDescription>
              </Alert>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="uphold-note">{t("adminReports.noteLabel")}</Label>
              <textarea
                id="uphold-note"
                rows={3}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder={t("adminReports.notePlaceholder")}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-start text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="space-y-2.5 rounded-lg border border-border bg-muted/20 p-3">
              <label className="flex cursor-pointer items-center gap-2 text-sm max-md:min-h-11">
                <input
                  type="checkbox"
                  checked={banSeller}
                  onChange={(e) => setBanSeller(e.target.checked)}
                  className="size-4 rounded border-input accent-destructive"
                />
                <span>{t("adminReports.banSellerLabel")}</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-sm max-md:min-h-11">
                <input
                  type="checkbox"
                  checked={reclassifyMerchant}
                  onChange={(e) => setReclassifyMerchant(e.target.checked)}
                  className="size-4 rounded border-input accent-primary"
                />
                <span>{t("adminReports.reclassifySellerLabel")}</span>
              </label>
            </div>
          </CardContent>

          <CardFooter className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={onClose}
            >
              {t("account.cancel")}
            </Button>
            <Button type="submit" variant="destructive" disabled={isPending}>
              {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              {isPending
                ? t("adminReports.processing")
                : t("adminReports.confirmUphold")}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
