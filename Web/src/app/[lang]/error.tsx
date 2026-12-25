"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/shared/error-state";
import { useI18n } from "@/hooks/use-i18n";
import { reportError } from "@/lib/observability/client";

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useI18n();

  useEffect(() => {
    reportError(error);
    console.error("[RouteErrorBoundary]", error);
  }, [error]);

  return (
    <div className="container mx-auto flex min-h-[60vh] items-center justify-center px-4 py-12">
      <ErrorState
        title={t("error.title")}
        description={t("error.body")}
        traceId={error.digest}
        onRetry={reset}
      />
    </div>
  );
}
