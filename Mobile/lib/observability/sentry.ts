import Constants from 'expo-constants'
import { Platform } from 'react-native'
import { isExpectedError, scrubBreadcrumb, scrubEvent } from '@/lib/observability/scrub'
import { isExpoGo } from '@/lib/utils/expo-go'

/**
 * Error reporting, off unless `EXPO_PUBLIC_SENTRY_DSN` is set. Errors only: no tracing,
 * replay, profiling, screenshots or sessions. Nothing here may ever throw.
 */

type SentryModule = typeof import('@sentry/react-native')

let sdk: SentryModule | null = null

function environment(): string {
  const extra = Constants.expoConfig?.extra as { appEnvironment?: string } | undefined
  return extra?.appEnvironment ?? (__DEV__ ? 'development' : 'production')
}

export function initSentry(): boolean {
  sdk = null
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim()
  if (!dsn || Platform.OS === 'web' || isExpoGo()) return false
  try {
    // Loaded lazily so a runtime without the native module never evaluates it.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Sentry = require('@sentry/react-native') as SentryModule
    Sentry.init({
      dsn,
      environment: environment(),
      sendDefaultPii: false,
      enableAutoSessionTracking: false,
      enableAutoPerformanceTracing: false,
      enableCaptureFailedRequests: false,
      attachScreenshot: false,
      attachViewHierarchy: false,
      // Native breadcrumbs bypass `beforeBreadcrumb`, so URLs must not be recorded there.
      ...({ enableNetworkBreadcrumbs: false } as object),
      beforeSend: (event, hint) => (isExpectedError(hint?.originalException) ? null : scrubEvent(event)),
      beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
    })
    sdk = Sentry
    return true
  } catch {
    return false
  }
}

export function captureError(error: unknown): void {
  try {
    sdk?.captureException(error)
  } catch {
    // Reporting must never make a failure worse.
  }
}

/** The id only: never the email, name or phone. */
export function setErrorReportingUser(userId: string | null): void {
  try {
    sdk?.setUser(userId ? { id: userId } : null)
  } catch {
    // As above.
  }
}
