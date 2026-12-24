import React from 'react'
import { Text, TouchableOpacity } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import { LanguageSync } from '@/components/i18n/LanguageSync'
import { I18nProvider, useI18n } from '@/contexts/I18nContext'
import { getCurrentLanguage, LANGUAGE_STORAGE_KEY } from '@/lib/i18n/language'

const mockUseAuth = jest.fn()
jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}))

const mockGetMe = jest.fn()
const mockUpdateLanguage = jest.fn()
jest.mock('@/lib/services/auth.service', () => ({
  getMe: () => mockGetMe(),
  updateLanguage: (language: string) => mockUpdateLanguage(language),
}))

const signedIn = { session: { user: { id: 'u-1', preferredLanguage: 'ar' } } }

function Probe() {
  const { lang, setLang } = useI18n()
  return (
    <TouchableOpacity testID="toggle" onPress={() => setLang(lang === 'en' ? 'ar' : 'en')}>
      <Text testID="lang">{lang}</Text>
    </TouchableOpacity>
  )
}

const app = () => (
  <I18nProvider>
    <Probe />
    <LanguageSync />
  </I18nProvider>
)

describe('stored language and account sync', () => {
  beforeEach(async () => {
    jest.clearAllMocks()
    await AsyncStorage.clear()
    mockUseAuth.mockReturnValue({ session: null })
    mockGetMe.mockResolvedValue({ preferredLanguage: 'ar' })
    mockUpdateLanguage.mockResolvedValue({})
  })

  it('remembers a pick and restores it at the next start', async () => {
    const first = await render(app())
    await waitFor(() => expect(first.getByTestId('lang').props.children).toBe('ar'))

    await fireEvent.press(first.getByTestId('toggle'))

    await expect(AsyncStorage.getItem(LANGUAGE_STORAGE_KEY)).resolves.toBe('en')
    expect(mockUpdateLanguage).not.toHaveBeenCalled()
    await first.unmount()

    const second = await render(app())
    await waitFor(() => expect(second.getByTestId('lang').props.children).toBe('en'))
    expect(getCurrentLanguage()).toBe('en')
  })

  it('sends the device pick to the account at sign-in when it differs', async () => {
    await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, 'en')
    mockUseAuth.mockReturnValue(signedIn)

    const screen = await render(app())

    await waitFor(() => expect(mockUpdateLanguage).toHaveBeenCalledWith('en'))
    expect(mockUpdateLanguage).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('lang').props.children).toBe('en')
  })

  it('sends nothing when the pick already matches the account', async () => {
    await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, 'ar')
    mockUseAuth.mockReturnValue(signedIn)

    await render(app())

    await waitFor(() => expect(mockGetMe).toHaveBeenCalled())
    await act(async () => {})
    expect(mockUpdateLanguage).not.toHaveBeenCalled()
  })

  it('adopts the account language without recording it as a pick', async () => {
    mockUseAuth.mockReturnValue(signedIn)
    mockGetMe.mockResolvedValue({ preferredLanguage: 'en' })

    const screen = await render(app())

    await waitFor(() => expect(screen.getByTestId('lang').props.children).toBe('en'))
    expect(mockUpdateLanguage).not.toHaveBeenCalled()
    await expect(AsyncStorage.getItem(LANGUAGE_STORAGE_KEY)).resolves.toBeNull()
  })

  it('sends a switch made while signed in and stays silent when it fails', async () => {
    mockUseAuth.mockReturnValue(signedIn)
    mockGetMe.mockRejectedValue(new Error('offline'))
    mockUpdateLanguage.mockRejectedValue(new Error('offline'))
    const screen = await render(app())
    await waitFor(() => expect(mockGetMe).toHaveBeenCalled())

    await fireEvent.press(screen.getByTestId('toggle'))
    await waitFor(() => expect(mockUpdateLanguage).toHaveBeenLastCalledWith('en'))
    await fireEvent.press(screen.getByTestId('toggle'))
    await waitFor(() => expect(mockUpdateLanguage).toHaveBeenLastCalledWith('ar'))

    expect(screen.getByTestId('lang').props.children).toBe('ar')
  })
})
