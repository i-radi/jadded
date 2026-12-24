import React from 'react'
import { AppState, Text } from 'react-native'
import { act, render, waitFor } from '@testing-library/react-native'
import AccountScreen from '@/app/(tabs)/account'
import MyListingsScreen from '@/app/listings/mine'
import SubscriptionLayout from '@/app/subscription/_layout'
import { ListingCard } from '@/components/listings/ListingCard'
import { I18nProvider } from '@/contexts/I18nContext'
import { PublicConfigContext, PublicConfigProvider, usePublicConfig } from '@/contexts/PublicConfigContext'
import { ApiRequestError } from '@/lib/api/http'
import { en } from '@/lib/i18n/en'
import type { PublicListingSummary } from '@/lib/services/listings.service'
import { loadIndividualsOnlyChoice, saveIndividualsOnlyChoice } from '@/lib/storage/individuals-only'

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)

jest.mock('expo-router', () => {
  const { Text: MockText } = require('react-native')
  return {
    useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
    Redirect: ({ href }: { href: string }) => <MockText testID="redirect">{href}</MockText>,
    Stack: () => <MockText testID="stack">stack</MockText>,
  }
})

const mockSession = { accessToken: 'a', refreshToken: 'r', expiresAt: 0 }
jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ session: mockSession, loading: false, signOut: jest.fn(), updateUser: jest.fn() }),
}))
jest.mock('@/components/AuthGuard', () => ({ AuthGuard: ({ children }: { children: React.ReactNode }) => children }))
jest.mock('@/components/auth/WhatsAppOtpModal', () => ({ WhatsAppOtpModal: () => null }))
jest.mock('@/lib/services/auth.service', () => ({ getMe: jest.fn().mockRejectedValue(new Error('offline')) }))

const mockGetPublicConfig = jest.fn()
jest.mock('@/lib/services/config.service', () => ({ getPublicConfig: () => mockGetPublicConfig() }))

const mockGetMySubscription = jest.fn()
jest.mock('@/lib/services/subscriptions.service', () => ({
  getMySubscription: () => mockGetMySubscription(),
  boostListing: jest.fn(),
}))

jest.mock('@/lib/services/listings.service', () => ({
  getSellerQuota: jest.fn().mockResolvedValue({ planCode: 'free', activeListingsCount: 1, maxActiveListings: 5 }),
  listMyListings: jest.fn().mockResolvedValue({
    items: [{ id: 'l-1', title: 'Fridge', status: 'Approved', priceEgp: 100, coverPhotoUrl: null }],
  }),
  resolveListingMediaUrl: (url: string) => url,
}))

const renderWith = (ui: React.ReactElement, paidPlansEnabled: boolean, loading = false) =>
  render(
    <PublicConfigProvider initialValue={{ paidPlansEnabled, loading }}>
      <I18nProvider initialLang="en">{ui}</I18nProvider>
    </PublicConfigProvider>,
  )

describe('free launch mode', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockGetMySubscription.mockResolvedValue(null)
  })

  it('waits while the config loads, then redirects or renders the subscription area', async () => {
    const loading = await renderWith(<SubscriptionLayout />, false, true)
    expect(loading.getByTestId('subscription-gate-loading')).toBeTruthy()
    expect(loading.queryByTestId('redirect')).toBeNull()

    const off = await renderWith(<SubscriptionLayout />, false)
    expect(off.getByTestId('redirect')).toHaveTextContent('/(tabs)')

    const on = await renderWith(<SubscriptionLayout />, true)
    expect(on.getByTestId('stack')).toBeTruthy()
  })

  it('keeps a user inside the subscription area when the flag is switched off mid-payment', async () => {
    const tree = (paidPlansEnabled: boolean) => (
      <PublicConfigContext.Provider value={{ paidPlansEnabled, individualsOnlyDefault: false, loading: false }}>
        <SubscriptionLayout />
      </PublicConfigContext.Provider>
    )
    const view = await render(tree(true))
    await view.rerender(tree(false))
    expect(view.getByTestId('stack')).toBeTruthy()
    expect(view.queryByTestId('redirect')).toBeNull()
  })

  it('hides account entries while disabled', async () => {
    const off = await renderWith(<AccountScreen />, false)
    expect(off.queryByTestId('account-pricing-button')).toBeNull()
    expect(off.queryByTestId('account-subscription-button')).toBeNull()

    const on = await renderWith(<AccountScreen />, true)
    expect(on.getByTestId('account-pricing-button')).toBeTruthy()
  })

  it('hides boost and the plan link and skips /subscriptions/me on my listings', async () => {
    const screen = await renderWith(<MyListingsScreen />, false)

    await waitFor(() => expect(screen.getByText('Fridge')).toBeTruthy())
    expect(screen.queryByTestId('boost-listing-l-1')).toBeNull()
    expect(screen.queryByTestId('mine-subscription-link')).toBeNull()
    expect(mockGetMySubscription).not.toHaveBeenCalled()
  })

  it('hides the featured badge', async () => {
    const item = { id: 'l-1', title: 'Fridge', isFeatured: true, priceEgp: 1, sellerAccountType: 'Individual' }
    const screen = await renderWith(
      <ListingCard item={item as PublicListingSummary} onPress={jest.fn()} onToggleFavorite={jest.fn()} />,
      false,
    )
    expect(screen.queryByText(en['discovery.featured'])).toBeNull()
  })

  it('fetches on start and on foreground, and keeps the last values when a refresh fails', async () => {
    let onChange: (status: string) => void = () => {}
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      onChange = listener as (status: string) => void
      return { remove: jest.fn() }
    })
    mockGetPublicConfig.mockResolvedValue({ paidPlansEnabled: true, individualsOnlyDefault: true })
    function Probe() {
      const c = usePublicConfig()
      return <Text testID="probe">{`${c.paidPlansEnabled}|${c.individualsOnlyDefault}|${c.loading}`}</Text>
    }

    const screen = await render(
      <PublicConfigProvider>
        <Probe />
      </PublicConfigProvider>,
    )
    await waitFor(() => expect(screen.getByTestId('probe')).toHaveTextContent('true|true|false'))

    mockGetPublicConfig.mockRejectedValue(new ApiRequestError('NETWORK_ERROR', 'down'))
    await act(async () => onChange('active'))
    await waitFor(() => expect(screen.getByTestId('probe')).toHaveTextContent('true|true|false'))
    spy.mockRestore()
  })

  it('remembers only an explicit individuals-only choice', async () => {
    await expect(loadIndividualsOnlyChoice()).resolves.toBeNull()
    await saveIndividualsOnlyChoice(false)
    await expect(loadIndividualsOnlyChoice()).resolves.toBe(false)
  })
})
