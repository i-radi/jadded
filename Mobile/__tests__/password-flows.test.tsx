import React from 'react'
import { fireEvent, render, waitFor } from '@testing-library/react-native'
import AccountScreen from '@/app/(tabs)/account'
import ForgotPasswordScreen from '@/app/(auth)/forgot-password'
import ResetPasswordScreen from '@/app/(auth)/reset-password'
import ChangePasswordScreen from '@/app/account/change-password'
import { I18nProvider } from '@/contexts/I18nContext'
import { ApiRequestError } from '@/lib/api/http'
import { en } from '@/lib/i18n/en'
import { isValidPassword } from '@/lib/utils/password'

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn() }
let mockParams: Record<string, string> = {}
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  Redirect: () => null,
}))

let mockSession: { accessToken: string; user?: { email: string } } | null = null
const mockSignIn = jest.fn()
const mockSignOut = jest.fn()
jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    session: mockSession,
    user: mockSession?.user ?? null,
    loading: false,
    signIn: mockSignIn,
    signOut: mockSignOut,
    updateUser: jest.fn(),
  }),
}))

jest.mock('@/components/auth/WhatsAppOtpModal', () => ({ WhatsAppOtpModal: () => null }))

const mockForgot = jest.fn()
const mockReset = jest.fn()
const mockChange = jest.fn()
const mockGetMe = jest.fn()
jest.mock('@/lib/services/auth.service', () => ({
  forgotPassword: (...args: unknown[]) => mockForgot(...args),
  resetPassword: (...args: unknown[]) => mockReset(...args),
  changePassword: (...args: unknown[]) => mockChange(...args),
  getMe: () => mockGetMe(),
}))

const wrapper = ({ children }: { children: React.ReactNode }) => <I18nProvider initialLang="en">{children}</I18nProvider>

beforeEach(() => {
  jest.clearAllMocks()
  mockParams = {}
  mockSession = null
  mockSignOut.mockResolvedValue(undefined)
  mockSignIn.mockResolvedValue(undefined)
})

describe('password rule', () => {
  it.each([
    ['Passw0rd', true],
    ['passw0rd', false],
    ['Password', false],
    ['Pa5s', false],
    [`A1${'a'.repeat(126)}`, true],
    [`A1${'a'.repeat(127)}`, false],
  ])('%s is valid: %s', (password, valid) => {
    expect(isValidPassword(password)).toBe(valid)
  })
})

describe('ForgotPasswordScreen', () => {
  it('shows the neutral confirmation, then carries the email to the reset screen', async () => {
    mockForgot.mockResolvedValue({ sent: true, cooldownSeconds: 60 })
    const { getByTestId } = await render(<ForgotPasswordScreen />, { wrapper })

    await fireEvent.changeText(getByTestId('forgot-email-input'), ' nobody@jadded.eg ')
    await fireEvent.press(getByTestId('forgot-submit-button'))

    await waitFor(() =>
      expect(getByTestId('forgot-confirmation').props.children).toBe(
        en['auth.forgot.sent'].replace('{{email}}', 'nobody@jadded.eg'),
      ),
    )
    expect(mockForgot).toHaveBeenCalledWith({ email: 'nobody@jadded.eg' })

    await fireEvent.press(getByTestId('forgot-continue-button'))
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/(auth)/reset-password',
      params: { email: 'nobody@jadded.eg', cooldown: '60' },
    })
  })

  it('shows a friendly network message', async () => {
    mockParams = { email: 'mona@jadded.eg' }
    mockForgot.mockRejectedValue(new ApiRequestError('NETWORK_ERROR', 'raw'))
    const view = await render(<ForgotPasswordScreen />, { wrapper })

    await fireEvent.press(view.getByTestId('forgot-submit-button'))

    await waitFor(() => expect(view.getByText(en['auth.err.network'])).toBeTruthy())
    expect(view.queryByTestId('forgot-confirmation')).toBeNull()
  })
})

describe('ResetPasswordScreen', () => {
  const fill = async (view: Awaited<ReturnType<typeof render>>) => {
    await fireEvent.changeText(view.getByTestId('otp-input'), '123456')
    await fireEvent.changeText(view.getByTestId('new-password-input'), 'Passw0rd')
    await fireEvent.press(view.getByTestId('reset-submit-button'))
  }

  beforeEach(() => {
    mockParams = { email: 'mona@jadded.eg', cooldown: '60' }
  })

  it('maps the invalid-code error and stays on the screen', async () => {
    mockReset.mockRejectedValue(new ApiRequestError('OTP_INVALID_OR_EXPIRED', 'raw'))
    const view = await render(<ResetPasswordScreen />, { wrapper })

    await fill(view)

    await waitFor(() =>
      expect(view.getByTestId('reset-error').props.children).toBe(en['auth.otpInvalidOrExpired']),
    )
    expect(mockRouter.dismissTo).not.toHaveBeenCalled()
  })

  it('goes to login with the success flag, dropping the revoked session', async () => {
    mockSession = { accessToken: 'a', user: { email: 'Mona@jadded.eg' } }
    mockReset.mockResolvedValue({ reset: true })
    const view = await render(<ResetPasswordScreen />, { wrapper })

    await fill(view)

    await waitFor(() =>
      expect(mockRouter.dismissTo).toHaveBeenCalledWith({
        pathname: '/(auth)/login',
        params: { passwordReset: '1' },
      }),
    )
    expect(mockReset).toHaveBeenCalledWith({ email: 'mona@jadded.eg', code: '123456', newPassword: 'Passw0rd' })
    expect(mockSignOut).toHaveBeenCalledTimes(1)
  })
})

describe('ChangePasswordScreen', () => {
  const submit = async () => {
    mockSession = { accessToken: 'a', user: { email: 'mona@jadded.eg' } }
    const view = await render(<ChangePasswordScreen />, { wrapper })
    await fireEvent.changeText(view.getByTestId('current-password-input'), 'OldPassw0rd')
    await fireEvent.changeText(view.getByTestId('new-password-input'), 'Passw0rd')
    await fireEvent.press(view.getByTestId('change-password-button'))
    return view
  }

  it('keeps the user signed in with the returned session', async () => {
    const next = { accessToken: 'new', refreshToken: 'new-r', expiresAt: 1 }
    mockChange.mockResolvedValue(next)

    const view = await submit()

    await waitFor(() => expect(view.getByTestId('change-password-success')).toBeTruthy())
    expect(mockSignIn).toHaveBeenCalledWith(next)
  })

  it.each([
    ['PASSWORD_CURRENT_INVALID', en['auth.err.passwordCurrentInvalid']],
    ['PASSWORD_NOT_SET', en['auth.err.passwordNotSet']],
    ['PASSWORD_SAME_AS_CURRENT', en['auth.err.passwordSameAsCurrent']],
  ])('maps %s to a friendly message', async (code, message) => {
    mockChange.mockRejectedValue(new ApiRequestError(code, 'raw'))

    const view = await submit()

    await waitFor(() => expect(view.getByTestId('change-password-error').props.children).toBe(message))
    expect(mockSignIn).not.toHaveBeenCalled()
  })
})

describe('AccountScreen password entry', () => {
  const profile = { id: 'u-1', fullName: 'Mona Ali', email: 'mona@jadded.eg', role: 'User', roles: ['User'] }

  beforeEach(() => {
    mockSession = { accessToken: 'a' }
  })

  it('offers "Change password" when the account has one', async () => {
    mockGetMe.mockResolvedValue({ ...profile, hasPassword: true })
    const view = await render(<AccountScreen />, { wrapper })
    await waitFor(() => expect(view.getByText(profile.email)).toBeTruthy())

    expect(view.getByText(en['account.changePassword'])).toBeTruthy()
    await fireEvent.press(view.getByTestId('account-password-button'))
    expect(mockRouter.push).toHaveBeenCalledWith('/account/change-password')
  })

  it('offers "Set a password" and opens the forgot flow with the email otherwise', async () => {
    mockGetMe.mockResolvedValue({ ...profile, hasPassword: false })
    const view = await render(<AccountScreen />, { wrapper })

    await waitFor(() => expect(view.getByText(en['account.setPassword'])).toBeTruthy())
    await fireEvent.press(view.getByTestId('account-password-button'))
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/(auth)/forgot-password',
      params: { email: profile.email },
    })
  })
})
