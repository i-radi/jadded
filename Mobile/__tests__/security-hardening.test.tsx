import React from 'react'
import { Text, TouchableOpacity } from 'react-native'
import { fireEvent, render, waitFor } from '@testing-library/react-native'
import * as AppleAuthentication from 'expo-apple-authentication'
import { GoogleSignin } from '@react-native-google-signin/google-signin'
import CompleteProfileScreen from '@/app/(auth)/complete-profile'
import LoginScreen from '@/app/(auth)/login'
import RegisterScreen from '@/app/(auth)/register'
import { DeleteAccountCard } from '@/components/account/DeleteAccountCard'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'
import { I18nProvider } from '@/contexts/I18nContext'
import { apiFetch, ApiRequestError, callApi } from '@/lib/api/http'
import { clearSession, getSession, saveSession } from '@/lib/api/session'
import { ar } from '@/lib/i18n/ar'
import { en } from '@/lib/i18n/en'
import { registerPushToken } from '@/lib/push/push-notifications'
import { deleteMyAccount } from '@/lib/services/auth.service'
import { describeAuthError } from '@/lib/utils/auth-errors'
import { describeSubscriptionError } from '@/lib/utils/subscription-errors'

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn() }
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({}),
}))

jest.mock('@/components/auth/SocialAuthButtons', () => ({ SocialAuthButtons: () => null }))
jest.mock('@/lib/push/push-notifications', () => ({
  registerPushToken: jest.fn().mockResolvedValue(null),
  unregisterPushToken: jest.fn().mockResolvedValue(undefined),
}))

const originalFetch = global.fetch

const reply = (status: number, body?: unknown, headers: Record<string, string> = {}) =>
  ({
    ok: status < 300,
    status,
    headers: new Headers(headers),
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  }) as unknown as Response
const ok = (data: unknown) => reply(200, { success: true, data })
const fail = (status: number, code: string, headers?: Record<string, string>) =>
  reply(status, { success: false, error: { code, message: 'raw' } }, headers)

const wrapper = ({ children }: { children: React.ReactNode }) => <I18nProvider initialLang="en">{children}</I18nProvider>
const t = (key: keyof typeof en, vars?: Record<string, string | number>) =>
  Object.entries(vars ?? {}).reduce((text, [k, v]) => text.replace(`{{${k}}}`, String(v)), en[key] as string)

const bodyOf = (fetchMock: jest.Mock, call = 0) => JSON.parse(fetchMock.mock.calls[call][1].body as string)

beforeEach(async () => {
  await clearSession()
  jest.clearAllMocks()
  delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID
  ;(AppleAuthentication.isAvailableAsync as jest.Mock).mockResolvedValue(false)
})

afterAll(() => {
  global.fetch = originalFetch
})

describe('deleteMyAccount', () => {
  it.each([[{ password: 'Passw0rd' }], [{ provider: 'apple' as const, idToken: 'tok' }]])(
    'sends the proof %j in a DELETE body and accepts 204',
    async (proof) => {
      const fetchMock = jest.fn().mockResolvedValue(reply(204))
      global.fetch = fetchMock

      await expect(deleteMyAccount(proof)).resolves.toBeUndefined()

      expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/auth\/me$/)
      expect(fetchMock.mock.calls[0][1].method).toBe('DELETE')
      expect(bodyOf(fetchMock)).toEqual(proof)
    },
  )
})

describe('DeleteAccountCard', () => {
  const onDeleted = jest.fn().mockResolvedValue(undefined)
  const onSetPassword = jest.fn()

  const open = async (hasPassword: boolean | undefined) => {
    const view = await render(
      <DeleteAccountCard hasPassword={hasPassword} onDeleted={onDeleted} onSetPassword={onSetPassword} />,
      { wrapper },
    )
    await fireEvent.press(view.getByTestId('delete-account-button'))
    return view
  }

  it('asks for the password and deletes with it', async () => {
    const fetchMock = jest.fn().mockResolvedValue(reply(204))
    global.fetch = fetchMock
    const view = await open(true)

    expect(view.queryByTestId('delete-confirm-google-button')).toBeNull()
    await fireEvent.press(view.getByTestId('delete-confirm-password-button'))
    expect(fetchMock).not.toHaveBeenCalled()

    await fireEvent.changeText(view.getByTestId('delete-password-input'), 'Passw0rd')
    await fireEvent.press(view.getByTestId('delete-confirm-password-button'))

    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1))
    expect(bodyOf(fetchMock)).toEqual({ password: 'Passw0rd' })
  })

  it.each([
    [400, 'PASSWORD_CURRENT_INVALID', en['auth.err.passwordCurrentInvalid']],
    [400, 'REAUTH_REQUIRED', en['account.delete.err.reauthRequired']],
    [403, 'REAUTH_FAILED', en['account.delete.err.reauthFailed']],
    [403, 'ADMIN_SELF_DELETE_NOT_ALLOWED', en['account.delete.err.adminNotAllowed']],
  ])('shows a friendly message for %i %s and stays signed in', async (status, code, message) => {
    global.fetch = jest.fn().mockResolvedValue(fail(status, code))
    const view = await open(true)

    await fireEvent.changeText(view.getByTestId('delete-password-input'), 'wrong')
    await fireEvent.press(view.getByTestId('delete-confirm-password-button'))

    await waitFor(() => expect(view.getByTestId('delete-account-error').props.children).toBe(message))
    expect(onDeleted).not.toHaveBeenCalled()
  })

  it('signs out of Google first so a social-only account sends a fresh token', async () => {
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web-client'
    const fetchMock = jest.fn().mockResolvedValue(reply(204))
    global.fetch = fetchMock
    const view = await open(false)

    expect(view.queryByTestId('delete-password-input')).toBeNull()
    await fireEvent.press(view.getByTestId('delete-confirm-google-button'))

    await waitFor(() => expect(onDeleted).toHaveBeenCalled())
    expect((GoogleSignin.signOut as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(
      (GoogleSignin.signIn as jest.Mock).mock.invocationCallOrder[0],
    )
    expect(bodyOf(fetchMock)).toEqual({ provider: 'google', idToken: 'mock-google-id-token' })
  })

  it('re-runs Apple sign-in', async () => {
    ;(AppleAuthentication.isAvailableAsync as jest.Mock).mockResolvedValue(true)
    const fetchMock = jest.fn().mockResolvedValue(reply(204))
    global.fetch = fetchMock
    const view = await open(false)

    await fireEvent.press(await waitFor(() => view.getByTestId('delete-confirm-apple-button')))

    await waitFor(() => expect(onDeleted).toHaveBeenCalled())
    expect(bodyOf(fetchMock)).toEqual({ provider: 'apple', idToken: 'mock-apple-id-token' })
  })

  it('does nothing when the provider sheet is closed', async () => {
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web-client'
    ;(GoogleSignin.signIn as jest.Mock).mockResolvedValueOnce({ type: 'cancelled', data: null })
    global.fetch = jest.fn()
    const view = await open(false)

    await fireEvent.press(view.getByTestId('delete-confirm-google-button'))

    await waitFor(() => expect(GoogleSignin.signIn).toHaveBeenCalled())
    expect(global.fetch).not.toHaveBeenCalled()
    expect(view.queryByTestId('delete-account-error')).toBeNull()
  })

  it('offers "set a password" when no provider works on this device', async () => {
    const view = await open(false)

    expect(view.getByText(en['account.delete.noProvider'])).toBeTruthy()
    await fireEvent.press(view.getByTestId('delete-set-password-button'))
    expect(onSetPassword).toHaveBeenCalled()
  })
})

describe('TOO_MANY_ATTEMPTS', () => {
  it.each([
    ['30', 1],
    ['60', 1],
    ['61', 2],
    ['900', 15],
  ])('Retry-After %s reads as %i minute(s)', async (header, minutes) => {
    global.fetch = jest.fn().mockResolvedValue(fail(429, 'TOO_MANY_ATTEMPTS', { 'Retry-After': header }))

    const err = await callApi('/api/auth/login', { auth: false }).catch((e: unknown) => e)

    expect(describeAuthError(err, t)).toBe(t('auth.err.tooManyAttempts', { minutes }))
  })

  it('copes without the header', () => {
    expect(describeAuthError(new ApiRequestError('TOO_MANY_ATTEMPTS', 'raw'), t)).toBe(
      en['auth.err.tooManyAttemptsLater'],
    )
  })

  it('is shown on the login screen', async () => {
    global.fetch = jest.fn().mockResolvedValue(fail(429, 'TOO_MANY_ATTEMPTS', { 'Retry-After': '120' }))
    const view = await render(<LoginScreen />, { wrapper })

    await fireEvent.changeText(view.getByLabelText(en['auth.email']), 'mona@jadded.eg')
    await fireEvent.changeText(view.getByLabelText(en['auth.password']), 'Passw0rd')
    await fireEvent.press(view.getByText(en['auth.signIn']))

    await waitFor(() =>
      expect(view.getByTestId('login-error').props.children).toBe(t('auth.err.tooManyAttempts', { minutes: 2 })),
    )
  })
})

describe('PHONE_ALREADY_IN_USE', () => {
  it('marks the phone field on register until the number changes', async () => {
    global.fetch = jest.fn().mockResolvedValue(fail(409, 'PHONE_ALREADY_IN_USE'))
    const view = await render(<RegisterScreen />, { wrapper })

    await fireEvent.changeText(view.getByLabelText(en['auth.fullName']), 'Mona Ali')
    await fireEvent.changeText(view.getByLabelText(en['auth.email']), 'mona@jadded.eg')
    await fireEvent.changeText(view.getByLabelText(en['auth.phone']), '01012345678')
    await fireEvent.changeText(view.getByLabelText(en['auth.password']), 'Passw0rd')
    await fireEvent.press(view.getByText(en['auth.register']))

    await waitFor(() => expect(view.getByText(en['auth.err.phoneInUse'])).toBeTruthy())
    await fireEvent.changeText(view.getByLabelText(en['auth.phone']), '01112345678')
    expect(view.queryByText(en['auth.err.phoneInUse'])).toBeNull()
  })

  it('marks the phone field on complete-profile', async () => {
    global.fetch = jest.fn().mockResolvedValue(fail(409, 'PHONE_ALREADY_IN_USE'))
    const view = await render(<CompleteProfileScreen />, { wrapper })

    await fireEvent.changeText(view.getByLabelText(en['auth.fullName']), 'Mona Ali')
    await fireEvent.changeText(view.getByLabelText(en['auth.phone']), '01012345678')
    await fireEvent.press(view.getByTestId('save-profile-button'))

    await waitFor(() => expect(view.getByText(en['auth.err.phoneInUse'])).toBeTruthy())
    expect(mockRouter.replace).not.toHaveBeenCalled()
  })
})

describe('private storage refusal', () => {
  it('has its own message in both languages', () => {
    const err = new ApiRequestError('PRIVATE_STORAGE_UNCONFIGURED', 'raw')
    expect(describeSubscriptionError(err, t)).toBe(en['subscription.err.privateStorageUnavailable'])
    expect(ar['subscription.err.privateStorageUnavailable']).toBeTruthy()
  })
})

describe('session handling under refresh-token rotation', () => {
  const stored = { accessToken: 'old', refreshToken: 'refresh-1', expiresAt: Date.now() + 600_000, user: { id: 'u' } }
  const fresh = { accessToken: 'new', refreshToken: 'refresh-2', expiresAt: Date.now() + 600_000 }

  it.each(['REFRESH_ALREADY_ROTATED', 'CONCURRENCY_CONFLICT'])('keeps the session on 409 %s', async (code) => {
    await saveSession(stored as never)
    global.fetch = jest.fn().mockImplementation(async (url: string) =>
      url.endsWith('/api/auth/refresh') ? fail(409, code) : fail(401, 'UNAUTHORIZED'),
    )

    const res = await apiFetch('/api/listings/mine')

    expect(res.success).toBe(false)
    expect(getSession()?.refreshToken).toBe('refresh-1')
  })

  it('does not clear a session replaced while the old refresh was in flight', async () => {
    await saveSession(stored as never)
    global.fetch = jest.fn().mockImplementation(async (url: string, init: RequestInit) => {
      if (url.endsWith('/api/auth/refresh')) {
        await saveSession(fresh)
        return fail(401, 'INVALID_REFRESH_TOKEN')
      }
      const auth = (init.headers as Record<string, string>).Authorization
      return auth === 'Bearer new' ? ok({}) : fail(401, 'UNAUTHORIZED')
    })

    const res = await apiFetch('/api/listings/mine')

    expect(res.success).toBe(true)
    expect(getSession()?.refreshToken).toBe('refresh-2')
  })

  function Probe() {
    const { user, updateUser, signOut, signIn } = useAuth()
    return (
      <>
        <Text>{user?.id ?? 'none'}</Text>
        <TouchableOpacity testID="update" onPress={() => void updateUser({ ...user!, fullName: 'N' })} />
        <TouchableOpacity testID="out" onPress={() => void signOut()} />
        <TouchableOpacity testID="in" onPress={() => void signIn(fresh)} />
      </>
    )
  }

  const mount = async () => {
    await saveSession(stored as never)
    const view = await render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    )
    await waitFor(() => expect(view.getByText('u')).toBeTruthy())
    // The HTTP client rotated the pair behind the context's back.
    await saveSession({ ...stored, ...fresh } as never)
    return view
  }

  it('updating the user never writes a rotated refresh token back', async () => {
    const view = await mount()
    await fireEvent.press(view.getByTestId('update'))
    await waitFor(() => expect(getSession()?.user?.fullName).toBe('N'))
    expect(getSession()?.refreshToken).toBe('refresh-2')
  })

  it('sign-out revokes the current refresh token', async () => {
    const fetchMock = jest.fn().mockResolvedValue(reply(204))
    global.fetch = fetchMock
    const view = await mount()
    await fireEvent.press(view.getByTestId('out'))
    await waitFor(() => expect(getSession()).toBeNull())
    expect(bodyOf(fetchMock)).toEqual({ refreshToken: 'refresh-2' })
  })

  it('signing in with the new pair (password change) registers push again', async () => {
    const view = await mount()
    ;(registerPushToken as jest.Mock).mockClear()
    await fireEvent.press(view.getByTestId('in'))
    await waitFor(() => expect(registerPushToken).toHaveBeenCalledTimes(1))
  })
})
