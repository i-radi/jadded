import type { ApiResponse } from '@/lib/types/api.types'
import { expireSession, getSession, loadSession, saveSession, type AuthSession } from '@/lib/api/session'
import { ar } from '@/lib/i18n/ar'
import { en } from '@/lib/i18n/en'
import { getCurrentLanguage } from '@/lib/i18n/language'

export const API_BASE = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:5000').replace(/\/+$/, '')

const DEFAULT_TIMEOUT_MS = 20_000
const RENEW_MARGIN_MS = 30_000

export interface ApiFetchOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  query?: Record<string, string | number | boolean | null | undefined>
  auth?: boolean
  timeoutMs?: number
  signal?: AbortSignal
  headers?: Record<string, string>
  onHeaders?: (headers: Headers) => void
}

export class ApiRequestError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
    public readonly retryAfterSeconds?: number,
  ) {
    super(message)
    this.name = 'ApiRequestError'
  }
}

function buildUrl(path: string, query?: ApiFetchOptions['query']): string {
  const url = `${API_BASE}${path}`
  if (!query) return url
  const pairs = Object.entries(query)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
  return pairs.length > 0 ? `${url}?${pairs.join('&')}` : url
}

const failure = <T>(code: string, message: string, requestId?: string): ApiResponse<T> => ({
  success: false,
  error: { code, message },
  ...(requestId ? { requestId } : {}),
})

/** `Retry-After` is either delta-seconds or an HTTP date. */
function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined
  const seconds = /^\s*\d+\s*$/.test(value) ? Number(value) : Math.ceil((Date.parse(value) - Date.now()) / 1000)
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined
}

const networkFailure = <T>(requestId?: string) =>
  failure<T>('NETWORK_ERROR', (getCurrentLanguage() === 'ar' ? ar : en)['auth.err.network'], requestId)

async function send<T>(path: string, options: ApiFetchOptions, token: string | null): Promise<{ response: ApiResponse<T>; status: number }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS)
  options.signal?.addEventListener('abort', () => controller.abort())
  try {
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData
    const res = await fetch(buildUrl(path, options.query), {
      method: options.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        'Accept-Language': getCurrentLanguage(),
        ...(options.headers ?? {}),
        ...(options.body !== undefined && !isFormData ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body:
        options.body !== undefined
          ? isFormData
            ? (options.body as FormData)
            : JSON.stringify(options.body)
          : undefined,
      signal: controller.signal,
    })
    options.onHeaders?.(res.headers)
    const requestId = res.headers.get('x-request-id') ?? undefined
    const text = await res.text()
    const isGatewayOutage = res.status === 502 || res.status === 503 || res.status === 504
    if (!text) {
      if (isGatewayOutage) {
        return { status: res.status, response: networkFailure(requestId) }
      }
      return { status: res.status, response: res.ok ? { success: true, data: null as T, ...(requestId ? { requestId } : {}) } : failure(`HTTP_${res.status}`, `Request failed (${res.status})`, requestId) }
    }
    try {
      const body = JSON.parse(text) as ApiResponse<T>
      const retryAfter = parseRetryAfter(res.headers.get('retry-after'))
      if (retryAfter !== undefined && !body.success && body.error) body.error.retryAfterSeconds = retryAfter
      if (requestId && !body.requestId) {
        return { status: res.status, response: { ...body, requestId } }
      }
      return { status: res.status, response: body }
    } catch {
      if (isGatewayOutage) {
        return { status: res.status, response: networkFailure(requestId) }
      }
      return { status: res.status, response: failure('INTERNAL_ERROR', `Unreadable answer (${res.status})`, requestId) }
    }
  } catch {
    return { status: 0, response: networkFailure() }
  } finally {
    clearTimeout(timer)
  }
}

let renewing: Promise<boolean> | null = null

function renewSession(): Promise<boolean> {
  renewing ??= (async () => {
    const session = getSession()
    if (!session) return false
    const { response, status } = await send<AuthSession>('/api/auth/refresh', { method: 'POST', body: { refreshToken: session.refreshToken } }, null)
    // The session may have been replaced (password change) or dropped (sign-out) meanwhile:
    // the answer to the old token must neither overwrite nor clear it.
    const current = getSession()
    if (current?.refreshToken !== session.refreshToken) return current !== null
    if (response.success) {
      await saveSession(response.data)
      return true
    }
    // Anything else (notably 409 REFRESH_ALREADY_ROTATED) keeps the session.
    if (status === 401 || status === 403) {
      await expireSession()
    }
    return false
  })().finally(() => { renewing = null })
  return renewing
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<ApiResponse<T>> {
  if (options.auth === false) return (await send<T>(path, options, null)).response

  await loadSession()
  let session = getSession()
  if (session && session.expiresAt - Date.now() < RENEW_MARGIN_MS) {
    await renewSession()
    session = getSession()
  }

  const first = await send<T>(path, options, session?.accessToken ?? null)
  if (first.status !== 401 || !session) return first.response

  if (!(await renewSession())) return first.response
  return (await send<T>(path, options, getSession()?.accessToken ?? null)).response
}

export async function callApi<T = unknown>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const response = await apiFetch<T>(path, options)
  if (response.success) return response.data
  throw new ApiRequestError(
    response.error.code,
    response.error.message,
    response.error.details,
    response.error.retryAfterSeconds,
  )
}
