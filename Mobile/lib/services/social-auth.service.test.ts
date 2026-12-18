import { loginWithApple, loginWithGoogle } from '@/lib/services/social-auth.service'

describe('social-auth.service', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    jest.clearAllMocks()
  })

  afterAll(() => {
    global.fetch = originalFetch
  })

  it('loginWithGoogle posts idToken to /api/auth/oauth/google without auth header', async () => {
    const responseData = {
      accessToken: 'jwt-google',
      refreshToken: 'ref-google',
      expiresAt: Date.now() + 3600_000,
      requiresProfileCompletion: true,
      isNewUser: true,
      user: {
        id: 'u-g1',
        fullName: 'Google User',
        email: 'google@jadded.eg',
        role: 'User',
        roles: ['User'],
      },
    }
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers(),
      text: async () => JSON.stringify({ success: true, data: responseData }),
    } as unknown as Response)

    const result = await loginWithGoogle('google-id-token')

    expect(result.requiresProfileCompletion).toBe(true)
    expect(result.isNewUser).toBe(true)
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/auth/oauth/google')
    expect(init.method).toBe('POST')
    expect(init.headers.Authorization).toBeUndefined()
    expect(JSON.parse(init.body)).toEqual({ idToken: 'google-id-token' })
  })

  it('loginWithApple posts idToken and optional fullName to /api/auth/oauth/apple without auth header', async () => {
    const responseData = {
      accessToken: 'jwt-apple',
      refreshToken: 'ref-apple',
      expiresAt: Date.now() + 3600_000,
      requiresProfileCompletion: false,
      isNewUser: false,
      user: {
        id: 'u-a1',
        fullName: 'Sara Apple',
        email: 'priv@privaterelay.appleid.com',
        role: 'User',
        roles: ['User'],
      },
    }
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers(),
      text: async () => JSON.stringify({ success: true, data: responseData }),
    } as unknown as Response)

    const result = await loginWithApple('apple-id-token', 'Sara Apple')

    expect(result.isNewUser).toBe(false)
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/auth/oauth/apple')
    expect(init.method).toBe('POST')
    expect(init.headers.Authorization).toBeUndefined()
    expect(JSON.parse(init.body)).toEqual({ idToken: 'apple-id-token', fullName: 'Sara Apple' })
  })
})
