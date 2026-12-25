/**
 * Sentry settings shared by the browser, server and edge runtimes (STORY-062):
 * errors only (no tracing, replay or profiling) and no personal data.
 */
import type { BrowserOptions } from "@sentry/nextjs";
import { scrubBreadcrumb, scrubEvent } from "@/lib/observability/scrub";

export function buildSentryOptions(settings: {
  dsn: string;
  environment: string;
  release?: string;
}) {
  return {
    dsn: settings.dsn,
    environment: settings.environment,
    release: settings.release,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
      genAI: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
    },
    // Aborted and offline requests are not application errors.
    ignoreErrors: [
      /AbortError/,
      /The operation was aborted/,
      /NETWORK_ERROR/,
      /Failed to fetch/,
      /NetworkError when attempting to fetch resource/,
      /^(TypeError: )?Load failed/,
    ],
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb,
  } satisfies BrowserOptions;
}
