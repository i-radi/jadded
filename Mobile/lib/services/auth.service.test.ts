import {
  register,
  resendEmailOtp,
  updateProfile,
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
})
