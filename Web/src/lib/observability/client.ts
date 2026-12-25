import { env } from "@/config/env";

type Reporter = { captureException: (error: unknown) => unknown };

let reporter: Promise<Reporter | null> | null = null;

/** Starts browser error reporting once. Without a DSN nothing is loaded. */
export function startErrorReporting(): Promise<Reporter | null> {
  const dsn = env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return Promise.resolve(null);

  reporter ??= import("@/lib/observability/sentry-browser")
    .then(({ startBrowserSentry }) =>
      startBrowserSentry({
        dsn,
        environment: env.NEXT_PUBLIC_APP_ENV,
        release: env.NEXT_PUBLIC_SENTRY_RELEASE,
      })
    )
    // Reporting must never break the app.
    .catch(() => null);
  return reporter;
}

export function reportError(error: unknown): void {
  void startErrorReporting().then((sentry) => sentry?.captureException(error));
}
