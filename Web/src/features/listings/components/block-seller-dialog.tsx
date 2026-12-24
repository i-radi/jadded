"use client";

import { Ban, Flag, Loader2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useI18n } from "@/hooks/use-i18n";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import { useBlockSeller } from "@/features/listings/hooks/use-blocks";

interface BlockSellerDialogProps {
  sellerId: string;
  sellerName: string;
  onClose: () => void;
  onReport: () => void;
}

export function BlockSellerDialog({
  sellerId,
  sellerName,
  onClose,
  onReport,
}: BlockSellerDialogProps) {
  const { lang, t } = useI18n();
  const blockMutation = useBlockSeller();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="block-seller-title"
    >
      <Card className="max-h-full w-full max-w-md overflow-y-auto border-border shadow-lg">
        <CardHeader>
          <CardTitle
            id="block-seller-title"
            className="flex items-center gap-2 text-start"
          >
            <Ban className="size-5 shrink-0 text-destructive" />
            <span className="min-w-0 break-words">
              {t("blocks.confirmTitle").replace("{name}", sellerName)}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-start text-sm">
          {blockMutation.error ? (
            <Alert variant="destructive">
              <AlertDescription>
                {getUserFriendlyErrorMessage(blockMutation.error, lang)}
              </AlertDescription>
            </Alert>
          ) : null}
          <p>{t("blocks.confirmBody")}</p>
          <Button
            variant="link"
            className="min-h-11 px-0"
            disabled={blockMutation.isPending}
            onClick={onReport}
          >
            <Flag className="size-4" />
            {t("blocks.reportInstead")}
          </Button>
        </CardContent>
        <CardFooter className="flex flex-wrap justify-end gap-2">
          <Button
            variant="outline"
            className="min-h-11"
            disabled={blockMutation.isPending}
            onClick={onClose}
          >
            {t("account.cancel")}
          </Button>
          <Button
            variant="destructive"
            className="min-h-11"
            disabled={blockMutation.isPending}
            onClick={() =>
              blockMutation.mutate(
                { userId: sellerId, name: sellerName },
                { onSuccess: onClose }
              )
            }
          >
            {blockMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : null}
            {t("blocks.blockBtn")}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
