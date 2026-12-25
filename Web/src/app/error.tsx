"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/shared/error-state";
import { reportError } from "@/lib/observability/client";

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportError(error);
    console.error("[RouteErrorBoundary]", error);
  }, [error]);

  return (
    <div className="container mx-auto flex min-h-[60vh] items-center justify-center px-4 py-12">
      <ErrorState
        title="Something went wrong"
        description="An unexpected error occurred while rendering this page. You can retry or return to the storefront."
        traceId={error.digest}
        onRetry={reset}
      />
    </div>
  );
}
