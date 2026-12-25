"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, X, XCircle } from "lucide-react";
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
import {
  createApproveProofSchema,
  createRejectProofSchema,
} from "@/features/admin-payments/schemas/payment-schemas";
import type { AdminManualProof } from "@/features/admin-payments/types";
import { formatNumber } from "@/lib/i18n/format";

const TEXTAREA_CLASSES =
  "flex w-full rounded-md border border-input bg-background px-3 py-2 text-start text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:border-destructive";

interface ReviewProofModalProps {
  mode: "approve" | "reject";
  proof: AdminManualProof;
  isPending: boolean;
  onClose: () => void;
  /** Resolves on success; rejects with the API error (rendered in the dialog). */
  onConfirm: (text: string) => Promise<void>;
}

export function ReviewProofModal({
  mode,
  proof,
  isPending,
  onClose,
  onConfirm,
}: ReviewProofModalProps) {
  const { lang, t } = useI18n();
  const isReject = mode === "reject";

  const [text, setText] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [rootError, setRootError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setRootError(null);

    const parsed = isReject
      ? createRejectProofSchema(t).safeParse({ reason: text })
      : createApproveProofSchema(t).safeParse({ note: text });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? t("val.fieldRequired"));
      return;
    }
    setFieldError(null);

    const value = "reason" in parsed.data ? parsed.data.reason : parsed.data.note;
    try {
      await onConfirm(value);
      onClose();
    } catch (error) {
      setRootError(getUserFriendlyErrorMessage(error, lang));
    }
  };

  const planName = lang === "ar" ? proof.planNameAr : proof.planNameEn;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="review-proof-title"
    >
      <Card className="max-h-full w-full max-w-md overflow-y-auto overscroll-contain border-border shadow-lg">
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
          <div className="space-y-1 text-start">
            <CardTitle
              id="review-proof-title"
              className={
                isReject
                  ? "flex items-center gap-2 text-destructive"
                  : "flex items-center gap-2"
              }
            >
              {isReject ? (
                <XCircle className="size-5" />
              ) : (
                <CheckCircle2 className="size-5 text-primary" />
              )}
              <span>
                {isReject
                  ? t("adminPayments.rejectTitle")
                  : t("adminPayments.approveTitle")}
              </span>
            </CardTitle>
            <CardDescription>
              {proof.userName} — {planName} —{" "}
              <span dir="ltr" className="font-mono">
                {formatNumber(proof.amountEgp, lang)}{" "}
                {t("adminCategories.egp")}
              </span>
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            disabled={isPending}
            aria-label={t("common.close")}
          >
            <X className="size-4" />
          </Button>
        </CardHeader>

        <form onSubmit={handleSubmit} noValidate>
          <CardContent className="space-y-4 text-start">
            <p className="text-sm text-muted-foreground">
              {isReject
                ? t("adminPayments.rejectDesc")
                : t("adminPayments.approveDesc")}
            </p>

            {rootError ? (
              <Alert variant="destructive">
                <AlertDescription>{rootError}</AlertDescription>
              </Alert>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="review-proof-text">
                {isReject
                  ? t("adminPayments.reasonLabel")
                  : t("adminPayments.noteLabel")}
              </Label>
              <textarea
                id="review-proof-text"
                rows={3}
                maxLength={500}
                aria-invalid={!!fieldError}
                className={TEXTAREA_CLASSES}
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  if (fieldError) setFieldError(null);
                }}
              />
              {fieldError ? (
                <p className="text-start text-xs text-destructive">
                  {fieldError}
                </p>
              ) : null}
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
            <Button
              type="submit"
              variant={isReject ? "destructive" : "default"}
              disabled={isPending}
            >
              {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              {isPending
                ? t("adminReports.processing")
                : isReject
                  ? t("adminPayments.confirmReject")
                  : t("adminPayments.confirmApprove")}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
