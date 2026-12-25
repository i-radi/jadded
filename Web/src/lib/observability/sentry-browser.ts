/**
 * The only module that pulls the Sentry SDK into the browser bundle. Loaded
 * with `import()` from `client.ts`, and only when a DSN is configured.
 */
import { captureException, init } from "@sentry/nextjs";
import { buildSentryOptions } from "@/lib/observability/options";

export function startBrowserSentry(
  settings: Parameters<typeof buildSentryOptions>[0]
) {
  init(buildSentryOptions(settings));
  return { captureException };
}
