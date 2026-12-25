"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangle, Loader2, X } from "lucide-react";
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
import { isAppError } from "@/lib/errors/app-error";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";

const REASON_MIN = 5;
const REASON_MAX = 500;

interface TakedownDialogProps {
  listingTitle: string;
  isPending: boolean;
  onClose: () => void;
  /** Rejects when the API refuses; the dialog stays open and shows why. */
  onConfirm: (reason: string) => Promise<unknown>;
}

/** Admin takedown of a live listing: a reason and a warning that it is final. */
export function TakedownDialog({
  listingTitle,
  isPending,
  onClose,
  onConfirm,
}: TakedownDialogProps) {
  const { lang, t } = useI18n();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < REASON_MIN || trimmed.length > REASON_MAX) {
      setError(t("takedown.reasonLength"));
      return;
    }
    setError(null);
    try {
      await onConfirm(trimmed);
      onClose();
    } catch (cause) {
      const fieldMessage = isAppError(cause)
        ? cause.fieldErrors?.reason?.[0]
        : undefined;
      setError(fieldMessage ?? getUserFriendlyErrorMessage(cause, lang));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="takedown-title"
    >
      <Card className="max-h-full w-full max-w-md overflow-y-auto overscroll-contain border-border shadow-lg">
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
          <div className="space-y-1 text-start">
            <CardTitle
              id="takedown-title"
              className="flex items-center gap-2 text-destructive"
            >
              <AlertTriangle className="size-5" />
              <span>{t("takedown.title")}</span>
            </CardTitle>
            <CardDescription>{listingTitle}</CardDescription>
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

        <form onSubmit={handleSubmit} noValidate>
          <CardContent className="space-y-4 text-start">
            <Alert variant="destructive">
              <AlertDescription>{t("takedown.finalWarning")}</AlertDescription>
            </Alert>
            <div className="space-y-2">
              <Label htmlFor="takedown-reason">{t("takedown.reasonLabel")}</Label>
              <textarea
                id="takedown-reason"
                rows={3}
                maxLength={REASON_MAX}
                value={reason}
                aria-invalid={!!error}
                onChange={(event) => {
                  setReason(event.target.value);
                  setError(null);
                }}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-start text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              {error ? (
                <p role="alert" className="text-xs text-destructive">
                  {error}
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
            <Button type="submit" variant="destructive" disabled={isPending}>
              {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              {t("takedown.confirm")}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
