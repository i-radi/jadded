"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/hooks/use-i18n";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

interface ErrorStateProps {
  title?: string;
  description?: string;
  traceId?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title,
  description,
  traceId,
  onRetry,
}: ErrorStateProps) {
  const { t } = useI18n();
  return (
    <Card className="mx-auto w-full max-w-md border-destructive/30">
      <CardHeader className="items-center text-center">
        <div className="mb-2 flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertTriangle className="size-6" />
        </div>
        <CardTitle>{title ?? t("error.loadTitle")}</CardTitle>
      </CardHeader>
      <CardContent className="text-center">
        <p className="text-sm text-muted-foreground">
          {description ?? t("error.loadBody")}
        </p>
        {traceId ? (
          <p className="mt-3 rounded-md bg-muted px-2.5 py-1 font-mono text-xs text-muted-foreground">
            {t("error.traceId")}: <span dir="ltr">{traceId}</span>
          </p>
        ) : null}
      </CardContent>
      {onRetry ? (
        <CardFooter className="justify-center">
          <Button onClick={onRetry} variant="outline">
            <RotateCcw className="size-4" />
            {t("error.retry")}
          </Button>
        </CardFooter>
      ) : null}
    </Card>
  );
}
