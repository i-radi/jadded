/** Node and edge error reporting. Every function is a no-op without a DSN. */
import type { Instrumentation } from "next";
import { env } from "@/config/env";
import { buildSentryOptions } from "@/lib/observability/options";

// The public DSN is the fallback so one value can cover both sides.
const serverDsn = () => env.SENTRY_DSN ?? env.NEXT_PUBLIC_SENTRY_DSN;

export async function startServerErrorReporting(): Promise<void> {
  const dsn = serverDsn();
  if (!dsn) return;

  try {
    const Sentry = await import("@sentry/nextjs");
    Sentry.init(
      buildSentryOptions({
        dsn,
        environment: env.NEXT_PUBLIC_APP_ENV,
        release: env.NEXT_PUBLIC_SENTRY_RELEASE,
      })
    );
  } catch (error) {
    console.warn("Error reporting could not start", error);
  }
}

export const reportRequestError: Instrumentation.onRequestError = async (
  ...args
) => {
  if (!serverDsn()) return;

  try {
    const Sentry = await import("@sentry/nextjs");
    Sentry.captureRequestError(...args);
  } catch {
    // Reporting must never affect the request.
  }
};
