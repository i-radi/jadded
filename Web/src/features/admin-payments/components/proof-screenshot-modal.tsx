"use client";

import { ExternalLink, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { isSafeMediaUrl, resolveApiMediaUrl } from "@/lib/utils/media-url";
import { useI18n } from "@/hooks/use-i18n";
import type { AdminManualProof } from "@/features/admin-payments/types";

interface ProofScreenshotModalProps {
  proof: AdminManualProof;
  onClose: () => void;
}

export function ProofScreenshotModal({
  proof,
  onClose,
}: ProofScreenshotModalProps) {
  const { t } = useI18n();
  const src = isSafeMediaUrl(proof.screenshotUrl)
    ? resolveApiMediaUrl(proof.screenshotUrl)
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="proof-screenshot-title"
    >
      <Card className="flex max-h-[90vh] w-full max-w-2xl flex-col border-border shadow-lg">
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
          <div className="space-y-1 text-start">
            <CardTitle id="proof-screenshot-title">
              {t("adminPayments.screenshotTitle")}
            </CardTitle>
            <CardDescription>
              {proof.userName} —{" "}
              <span dir="ltr" className="font-mono">
                {proof.referenceNumber}
              </span>
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label={t("common.close")}
          >
            <X className="size-4" />
          </Button>
        </CardHeader>
        <CardContent className="space-y-3 overflow-y-auto">
          {src ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- Dynamic proxy/R2 proof image */}
              <img
                src={src}
                alt={t("adminPayments.screenshotTitle")}
                className="mx-auto max-h-[65vh] w-auto rounded-md border border-border object-contain"
              />
              <div className="flex justify-end">
                <a
                  href={src}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ size: "sm", variant: "outline" })}
                >
                  <ExternalLink className="size-3.5" />
                  {t("adminPayments.openOriginal")}
                </a>
              </div>
            </>
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t("adminPayments.noScreenshot")}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
