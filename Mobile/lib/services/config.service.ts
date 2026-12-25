import { callApi } from '@/lib/api/http'

/** `GET /api/config/public` (anonymous). Fetched at runtime so flags change without a new build. */
export interface PublicConfig {
  paidPlansEnabled: boolean
  individualsOnlyDefault: boolean
  freeLimitIndividual: number
  freeLimitMerchant: number
  freeDurationDays: number
  minVersionIos?: string | null
  minVersionAndroid?: string | null
  storeUrlIos?: string | null
  storeUrlAndroid?: string | null
  /** Version of the Terms and Privacy Policy now in force. */
  termsVersion?: string | null
  /** Limits for the working-proof video. */
  videoMaxSeconds?: number
  videoMaxMb?: number
}

export async function getPublicConfig(): Promise<PublicConfig> {
  return callApi<PublicConfig>('/api/config/public', { method: 'GET', auth: false, timeoutMs: 10_000 })
}
