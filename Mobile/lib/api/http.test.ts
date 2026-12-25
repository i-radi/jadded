import { apiFetch, callApi, ApiRequestError } from '@/lib/api/http'
import { clearSession, getSession, saveSession } from '@/lib/api/session'
import { setCurrentLanguage } from '@/lib/i18n/language'

describe('http client', () => {
  const originalFetch = global.fetch

  beforeEach(async () => {
    await clearSession()
    jest.clearAllMocks()
  })

  afterAll(() => {
    global.fetch = originalFetch
  })

  it('forwards X-Next-Cursor header via onHeaders', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'X-Next-Cursor': 'cursor-abc' }),
      text: async () => JSON.stringify({ success: true, data: [{ id: '1' }] }),
    } as unknown as Response)

    let nextCursor: string | null = null
    const res = await apiFetch<Array<{ id: string }>>('/api/listings/public', {
      auth: false,
      onHeaders: (h) => {
        nextCursor = h.get('X-Next-Cursor')
      },
    })

    expect(res.success).toBe(true)
    expect(nextCursor).toBe('cursor-abc')
  })

  it('sends the current app language as Accept-Language', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers(),
      text: async () => JSON.stringify({ success: true, data: null }),
    } as unknown as Response)
    global.fetch = fetchMock

    await apiFetch('/api/auth/register', { method: 'POST', auth: false, body: {} })
    setCurrentLanguage('en')
    await apiFetch('/api/auth/register', { method: 'POST', auth: false, body: {} })
    setCurrentLanguage('ar')

    expect(fetchMock.mock.calls.map(([, init]) => init.headers['Accept-Language'])).toEqual(['ar', 'en'])
  })

  it('throws ApiRequestError from callApi on failure envelope', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 404,
      headers: new Headers(),
      text: async () => JSON.stringify({ success: false, error: { code: 'LISTING_NOT_FOUND', message: 'Missing' } }),
    } as unknown as Response)

    await expect(callApi('/api/listings/123', { auth: false })).rejects.toBeInstanceOf(ApiRequestError)
  })

  it('shares a single refresh call across concurrent 401 responses', async () => {
    await saveSession({
      accessToken: 'expired-token',
      refreshToken: 'refresh-1',
      expiresAt: Date.now() + 600_000,
    })

    let refreshCount = 0
    global.fetch = jest.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/api/auth/refresh')) {
        refreshCount++
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          text: async () =>
            JSON.stringify({
              success: true,
              data: { accessToken: 'fresh-token', refreshToken: 'refresh-2', expiresAt: Date.now() + 600_000 },
            }),
        } as unknown as Response
      }

      const authHeader = (init?.headers as Record<string, string>)?.Authorization
      if (authHeader === 'Bearer fresh-token') {
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          text: async () => JSON.stringify({ success: true, data: { ok: true } }),
        } as unknown as Response
      }

      return {
        ok: false,
        status: 401,
        headers: new Headers(),
        text: async () => JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message: 'Expired' } }),
      } as unknown as Response
    })

    const [a, b] = await Promise.all([apiFetch('/api/listings/public'), apiFetch('/api/listings/public')])
    expect(a.success).toBe(true)
    expect(b.success).toBe(true)
    expect(refreshCount).toBe(1)
  })

  it('clears session when refresh returns 403 USER_BANNED', async () => {
    await saveSession({
      accessToken: 'expired-token',
      refreshToken: 'refresh-banned',
      expiresAt: Date.now() + 600_000,
    })

    global.fetch = jest.fn().mockImplementation(async (url: string) => {
      if (url.endsWith('/api/auth/refresh')) {
        return {
          ok: false,
          status: 403,
          headers: new Headers(),
          text: async () =>
            JSON.stringify({
              success: false,
              error: { code: 'USER_BANNED', message: 'Banned.' },
            }),
        } as unknown as Response
      }

      return {
        ok: false,
        status: 401,
        headers: new Headers(),
        text: async () => JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message: 'Expired' } }),
      } as unknown as Response
    })

    const res = await apiFetch('/api/listings/public')
    expect(res.success).toBe(false)
    expect(await getSession()).toBeNull()
  })
})
