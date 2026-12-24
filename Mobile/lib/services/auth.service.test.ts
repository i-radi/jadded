import {
  register,
  removeAvatar,
  resendEmailOtp,
  updateProfile,
  uploadAvatar,
  verifyEmailOtp,
} from '@/lib/services/auth.service'

describe('auth.service email OTP endpoints', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    jest.clearAllMocks()
  })

  afterAll(() => {
    global.fetch = originalFetch
  })

  it('register posts to /api/auth/register and returns verification metadata', async () => {
    const payload = {
      requiresEmailVerification: true,
      email: 'buyer@jadded.eg',
      expiresInSeconds: 600,
      resendCooldownSeconds: 60,
    }
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 201,
      headers: new Headers(),
      text: async () => JSON.stringify({ success: true, data: payload }),
    } as unknown as Response)

    const result = await register({
      fullName: 'Buyer',
      email: 'buyer@jadded.eg',
      password: 'StrongPass123!',
      phoneNumber: '01012345678',
      accountType: 'Individual',
    })

    expect(result).toEqual(payload)
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/auth/register'),
      expect.objectContaining({ method: 'POST' })
    )
  })

  it('verifyEmailOtp posts to /api/auth/email-otp/verify and returns AuthResponse', async () => {
    const authResponse = {
      accessToken: 'jwt-1',
      refreshToken: 'ref-1',
      expiresIn: 3600,
      user: {
        id: 'u-1',
        fullName: 'Buyer',
        email: 'buyer@jadded.eg',
        role: 'User',
        roles: ['User'],
        isEmailVerified: true,
      },
    }
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers(),
      text: async () => JSON.stringify({ success: true, data: authResponse }),
    } as unknown as Response)

    const result = await verifyEmailOtp({ email: 'buyer@jadded.eg', code: '123456' })

    expect(result.accessToken).toBe('jwt-1')
    expect(result.user?.isEmailVerified).toBe(true)
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/auth/email-otp/verify'),
      expect.objectContaining({ method: 'POST' })
    )
  })

  it('resendEmailOtp posts to /api/auth/email-otp/resend and returns cooldown info', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers(),
      text: async () =>
        JSON.stringify({ success: true, data: { sent: true, cooldownSeconds: 60 } }),
    } as unknown as Response)

    const result = await resendEmailOtp({ email: 'buyer@jadded.eg' })

    expect(result).toEqual({ sent: true, cooldownSeconds: 60 })
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/auth/email-otp/resend'),
      expect.objectContaining({ method: 'POST' })
    )
  })

  it('updateProfile sends PUT /api/auth/profile and returns updated AuthUser', async () => {
    const updatedUser = {
      id: 'u-1',
      fullName: 'Updated Buyer',
      email: 'buyer@jadded.eg',
      role: 'User',
      roles: ['User'],
      phoneNumber: '+201012345678',
      requiresProfileCompletion: false,
    }
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers(),
      text: async () => JSON.stringify({ success: true, data: updatedUser }),
    } as unknown as Response)

    const result = await updateProfile({
      fullName: 'Updated Buyer',
      phoneNumber: '01012345678',
      accountType: 'Individual',
    })

    expect(result.fullName).toBe('Updated Buyer')
    expect(result.requiresProfileCompletion).toBe(false)
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/auth/profile'),
      expect.objectContaining({ method: 'PUT' })
    )
  })

  describe('avatar endpoints', () => {
    const user = {
      id: 'u-1',
      fullName: 'Buyer',
      email: 'buyer@jadded.eg',
      isEmailVerified: true,
      requiresProfileCompletion: false,
    }

    it('uploadAvatar posts FormData with a single `file` field to /api/auth/me/avatar', async () => {
      const updated = { ...user, avatarUrl: '/api/auth/avatars/u1/abc.png' }
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers(),
        text: async () => JSON.stringify({ success: true, data: updated }),
      } as unknown as Response)
      const append = jest.spyOn(FormData.prototype, 'append')

      const result = await uploadAvatar({ uri: 'file:///tmp/me.png', name: 'me.png', type: 'image/png' })

      expect(result).toEqual(updated)
      const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
      expect(url).toMatch(/\/api\/auth\/me\/avatar$/)
      expect(init.method).toBe('POST')
      expect(init.body).toBeInstanceOf(FormData)
      expect(init.headers['Content-Type']).toBeUndefined()
      expect(append).toHaveBeenCalledTimes(1)
      expect(append).toHaveBeenCalledWith('file', { uri: 'file:///tmp/me.png', name: 'me.png', type: 'image/png' })
      append.mockRestore()
    })

    it('uploadAvatar defaults the file name and type', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers(),
        text: async () => JSON.stringify({ success: true, data: user }),
      } as unknown as Response)
      const append = jest.spyOn(FormData.prototype, 'append')

      await uploadAvatar({ uri: 'file:///tmp/me' })

      expect(append).toHaveBeenCalledWith('file', { uri: 'file:///tmp/me', name: 'avatar.jpg', type: 'image/jpeg' })
      append.mockRestore()
    })

    it.each(['FILE_TOO_LARGE', 'INVALID_FILE_TYPE'])('uploadAvatar surfaces HTTP 422 %s as ApiRequestError', async (code) => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 422,
        headers: new Headers(),
        text: async () => JSON.stringify({ success: false, error: { code, message: code } }),
      } as unknown as Response)

      await expect(uploadAvatar({ uri: 'file:///tmp/me.gif' })).rejects.toMatchObject({
        name: 'ApiRequestError',
        code,
      })
    })

    it('removeAvatar sends DELETE /api/auth/me/avatar and returns the updated user', async () => {
      const cleared = { ...user, avatarUrl: null }
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers(),
        text: async () => JSON.stringify({ success: true, data: cleared }),
      } as unknown as Response)

      const result = await removeAvatar()

      expect(result).toEqual(cleared)
      const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
      expect(url).toMatch(/\/api\/auth\/me\/avatar$/)
      expect(init.method).toBe('DELETE')
    })
  })
})
