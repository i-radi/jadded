"use client";

import { useState } from "react";
import { Flag, Loader2, X } from "lucide-react";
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
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import { useI18n } from "@/hooks/use-i18n";
import { useReportListing } from "@/features/listings/hooks/use-listings";
import type { ListingReportReason } from "@/features/listings/types";

interface ReportListingDialogProps {
  listingId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const REPORT_REASONS: {
  value: ListingReportReason;
  labelKey:
    | "listings.report.reasonFakePrice"
    | "listings.report.reasonMisleadingCondition"
    | "listings.report.reasonDisguisedMerchant"
    | "listings.report.reasonAlreadySold"
    | "listings.report.reasonScam"
    | "listings.report.reasonInappropriate";
}[] = [
  { value: "FakePrice", labelKey: "listings.report.reasonFakePrice" },
  {
    value: "MisleadingCondition",
    labelKey: "listings.report.reasonMisleadingCondition",
  },
  {
    value: "DisguisedMerchant",
    labelKey: "listings.report.reasonDisguisedMerchant",
  },
  { value: "AlreadySold", labelKey: "listings.report.reasonAlreadySold" },
  { value: "Scam", labelKey: "listings.report.reasonScam" },
  { value: "Inappropriate", labelKey: "listings.report.reasonInappropriate" },
];

export function ReportListingDialog({
  listingId,
  open,
  onOpenChange,
}: ReportListingDialogProps) {
  const { lang, t } = useI18n();
  const reportMutation = useReportListing();
  const [reason, setReason] = useState<ListingReportReason>("FakePrice");
  const [details, setDetails] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await reportMutation.mutateAsync({
        listingId,
        payload: {
          reason,
          details: details.trim() || null,
        },
      });
      setDetails("");
      onOpenChange(false);
    } catch (error) {
      setErrorMsg(getUserFriendlyErrorMessage(error, lang));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-listing-title"
    >
      <Card className="max-h-full w-full max-w-md overflow-y-auto overscroll-contain border-border shadow-lg">
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
          <div className="space-y-1 text-start">
            <CardTitle
              id="report-listing-title"
              className="flex items-center gap-2 text-destructive"
            >
              <Flag className="size-5" />
              <span>{t("listings.report.title")}</span>
            </CardTitle>
            <CardDescription>{t("listings.report.subtitle")}</CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onOpenChange(false)}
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
              <Label>{t("listings.report.reasonLabel")}</Label>
              <div className="space-y-1.5">
                {REPORT_REASONS.map((opt) => {
                  const selected = reason === opt.value;
                  return (
                    <label
                      key={opt.value}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 max-md:min-h-11 text-sm transition-colors ${
                        selected
                          ? "border-primary bg-primary/10 text-foreground"
                          : "border-border bg-background text-foreground hover:bg-muted/40"
                      }`}
                    >
                      <input
                        type="radio"
                        name="report-reason"
                        value={opt.value}
                        checked={selected}
                        onChange={() => setReason(opt.value)}
                        className="accent-primary"
                      />
                      <span>{t(opt.labelKey)}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="report-details">
                {t("listings.report.detailsLabel")}
              </Label>
              <textarea
                id="report-details"
                rows={3}
                maxLength={500}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder={t("listings.report.detailsPlaceholder")}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-start text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          </CardContent>

          <CardFooter className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={reportMutation.isPending}
              onClick={() => onOpenChange(false)}
            >
              {t("account.cancel")}
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={reportMutation.isPending}
            >
              {reportMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : null}
              {reportMutation.isPending
                ? t("listings.report.submitting")
                : t("listings.report.submitBtn")}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
