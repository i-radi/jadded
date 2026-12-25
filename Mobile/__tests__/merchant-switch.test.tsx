import React from 'react'
import { fireEvent, render, waitFor } from '@testing-library/react-native'
import CompleteProfileScreen from '@/app/(auth)/complete-profile'
import RegisterScreen from '@/app/(auth)/register'
import { I18nProvider } from '@/contexts/I18nContext'
import { ar } from '@/lib/i18n/ar'
import { en } from '@/lib/i18n/en'

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn() }),
  useLocalSearchParams: () => ({}),
}))
jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { fullName: 'Mona Ali' }, updateUser: jest.fn() }),
}))
jest.mock('@/components/auth/SocialAuthButtons', () => ({ SocialAuthButtons: () => null }))

const mockGetMe = jest.fn()
const mockUpdate = jest.fn()
jest.mock('@/lib/services/auth.service', () => ({
  getMe: () => mockGetMe(),
  updateProfile: (payload: unknown) => mockUpdate(payload),
  register: jest.fn(),
}))

const open = async (lang: 'en' | 'ar' = 'en') => {
  const dict = lang === 'en' ? en : ar
  const screen = await render(
    <I18nProvider initialLang={lang}>
      <CompleteProfileScreen />
    </I18nProvider>,
  )
  await fireEvent.changeText(screen.getByLabelText(dict['auth.phone']), '01012345678')
  await fireEvent.press(screen.getByText(dict['auth.merchant']))
  await fireEvent.changeText(screen.getByLabelText(dict['auth.showroomName']), 'Mona Store')
  await fireEvent.press(screen.getByTestId('save-profile-button'))
  return screen
}

describe('switching to a merchant account', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockGetMe.mockResolvedValue({ accountType: 'Individual' })
    mockUpdate.mockResolvedValue({})
  })

  it.each([
    ['en', en],
    ['ar', ar],
  ] as const)('warns first and saves only once confirmed (%s)', async (lang, dict) => {
    const screen = await open(lang)

    await waitFor(() => expect(screen.getByTestId('merchant-confirm')).toBeTruthy())
    for (const key of ['badge', 'limit', 'ranking', 'permanent'] as const) {
      expect(screen.getByText(dict[`auth.merchantConfirm.${key}`])).toBeTruthy()
    }
    expect(mockUpdate).not.toHaveBeenCalled()

    await fireEvent.press(screen.getByTestId('merchant-confirm-button'))

    await waitFor(() =>
      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ accountType: 'Merchant', showroomName: 'Mona Store' }),
      ),
    )
  })

  it('stays Individual on cancel', async () => {
    const screen = await open()
    await waitFor(() => expect(screen.getByTestId('merchant-confirm')).toBeTruthy())

    await fireEvent.press(screen.getByTestId('merchant-cancel-button'))

    expect(screen.queryByTestId('merchant-confirm')).toBeNull()
    expect(screen.queryByDisplayValue('Mona Store')).toBeNull()
    expect(mockUpdate).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByTestId('save-profile-button'))
    await waitFor(() =>
      expect(mockUpdate).toHaveBeenCalledWith(expect.objectContaining({ accountType: 'Individual' })),
    )
  })

  it('does not warn an account that is already a merchant', async () => {
    mockGetMe.mockResolvedValue({ accountType: 'Merchant' })
    const screen = await open()

    await waitFor(() => expect(mockUpdate).toHaveBeenCalled())
    expect(screen.queryByTestId('merchant-confirm')).toBeNull()
  })

  it('warns when the current account type cannot be read', async () => {
    mockGetMe.mockRejectedValue(new Error('offline'))
    const screen = await open()

    await waitFor(() => expect(screen.getByTestId('merchant-confirm')).toBeTruthy())
    expect(mockUpdate).not.toHaveBeenCalled()
  })

  it('notes the merchant limit and badge when registering as a merchant, without a confirmation', async () => {
    const screen = await render(
      <I18nProvider initialLang="en">
        <RegisterScreen />
      </I18nProvider>,
    )
    expect(screen.queryByTestId('merchant-signup-note')).toBeNull()

    await fireEvent.press(screen.getByText(en['auth.merchant']))

    expect(screen.getByText(en['auth.merchantSignupNote'])).toBeTruthy()
    expect(screen.queryByTestId('merchant-confirm')).toBeNull()
  })
})
