import React from 'react'
import { fireEvent, render, waitFor } from '@testing-library/react-native'
import CompleteProfileScreen from '@/app/(auth)/complete-profile'
import LoginScreen from '@/app/(auth)/login'
import RegisterScreen from '@/app/(auth)/register'
import VerifyEmailScreen from '@/app/(auth)/verify-email'
import { I18nProvider } from '@/contexts/I18nContext'
import { en } from '@/lib/i18n/en'

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn() }
let mockParams: Record<string, string> = {}
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}))

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: null, signIn: jest.fn(), updateUser: jest.fn() }),
}))

jest.mock('@/components/auth/SocialAuthButtons', () => ({ SocialAuthButtons: () => null }))

const mockVerify = jest.fn()
jest.mock('@/lib/services/auth.service', () => ({
  login: jest.fn(),
  register: jest.fn(),
  verifyEmailOtp: () => mockVerify(),
  resendEmailOtp: jest.fn(),
  updateProfile: jest.fn(),
}))

const wrapper = ({ children }: { children: React.ReactNode }) => <I18nProvider initialLang="en">{children}</I18nProvider>
const returnTo = '/listings/mine'

async function verifyEmail(requiresProfileCompletion: boolean) {
  mockVerify.mockResolvedValue({ user: { requiresProfileCompletion } })
  const screen = await render(<VerifyEmailScreen />, { wrapper })
  await fireEvent.changeText(screen.getByDisplayValue(''), '123456')
  await fireEvent.press(screen.getByText(en['auth.verifyEmailBtn']))
  await waitFor(() => expect(mockVerify).toHaveBeenCalled())
}

describe('return path through sign-up', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockParams = { returnTo, email: 'mona@jadded.eg' }
  })

  it('hands it from login to register without leaving login behind', async () => {
    const screen = await render(<LoginScreen />, { wrapper })

    await fireEvent.press(screen.getByTestId('register-link'))

    expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/(auth)/register', params: { returnTo } })
  })

  it('hands it from register back to login', async () => {
    const screen = await render(<RegisterScreen />, { wrapper })

    await fireEvent.press(screen.getByText(en['auth.hasAccount']))

    expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/(auth)/login', params: { returnTo } })
  })

  it('lands there after email verification', async () => {
    await verifyEmail(false)

    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(returnTo))
  })

  it('carries it on to profile completion, which lands there', async () => {
    await verifyEmail(true)
    await waitFor(() =>
      expect(mockRouter.replace).toHaveBeenCalledWith({
        pathname: '/(auth)/complete-profile',
        params: { returnTo },
      }),
    )

    const screen = await render(<CompleteProfileScreen />, { wrapper })
    await fireEvent.press(screen.getByText(en['auth.skipForNow']))

    expect(mockRouter.dismissTo).toHaveBeenCalledWith(returnTo)
  })

  it('ignores a return path that leaves the app', async () => {
    mockParams = { returnTo: 'https://evil.example' }
    const screen = await render(<CompleteProfileScreen />, { wrapper })

    await fireEvent.press(screen.getByText(en['auth.skipForNow']))

    expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)')
    expect(mockRouter.dismissTo).not.toHaveBeenCalled()
  })
})
