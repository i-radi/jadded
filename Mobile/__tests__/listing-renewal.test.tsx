import React from 'react'
import { fireEvent, render, waitFor } from '@testing-library/react-native'
import MyListingsScreen from '@/app/listings/mine'
import { I18nProvider } from '@/contexts/I18nContext'
import { PublicConfigProvider } from '@/contexts/PublicConfigContext'
import { ApiRequestError } from '@/lib/api/http'
import { en } from '@/lib/i18n/en'
import { sellerDisplayStatus } from '@/lib/utils/listing-display'

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)

const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }))
jest.mock('@/components/AuthGuard', () => ({ AuthGuard: ({ children }: { children: React.ReactNode }) => children }))
jest.mock('@/lib/services/subscriptions.service', () => ({ getMySubscription: jest.fn(), boostListing: jest.fn() }))

const mockList = jest.fn()
const mockQuota = jest.fn()
const mockRenew = jest.fn()
const mockReactivate = jest.fn()
jest.mock('@/lib/services/listings.service', () => ({
  getSellerQuota: () => mockQuota(),
  listMyListings: () => mockList(),
  renewListing: (id: string) => mockRenew(id),
  reactivateListing: (id: string) => mockReactivate(id),
  resolveListingMediaUrl: (url: string) => url,
}))

const item = (over: Record<string, unknown>) => ({
  id: 'l-1',
  title: 'Fridge',
  priceEgp: 100,
  status: 'Approved',
  condition: 'UsedGood',
  createdAt: '2020-01-01T00:00:00Z',
  ...over,
})

const renderScreen = async (over: Record<string, unknown>) => {
  mockList.mockResolvedValue({ items: [item(over)] })
  const screen = await render(
    <PublicConfigProvider initialValue={{ paidPlansEnabled: false, loading: false }}>
      <I18nProvider initialLang="en">
        <MyListingsScreen />
      </I18nProvider>
    </PublicConfigProvider>,
  )
  await waitFor(() => expect(screen.getByText('Fridge')).toBeTruthy(), { timeout: 10_000 })
  return screen
}

describe('listing renewal', () => {
  jest.setTimeout(30_000)
  beforeEach(() => {
    jest.clearAllMocks()
    mockQuota.mockResolvedValue({ planCode: 'free', activeListingsCount: 1, maxActiveListings: 5 })
  })

  it('treats an approved listing past expiry as expired', () => {
    const now = Date.parse('2026-01-10T00:00:00Z')
    expect(sellerDisplayStatus('Approved', '2026-01-09T00:00:00Z', now)).toBe('Expired')
    expect(sellerDisplayStatus('Approved', '2026-01-11T00:00:00Z', now)).toBe('Approved')
    expect(sellerDisplayStatus('Approved', null, now)).toBe('Approved')
    expect(sellerDisplayStatus('Sold', '2026-01-09T00:00:00Z', now)).toBe('Sold')
  })

  it('renews an expired listing and reloads list and quota', async () => {
    mockRenew.mockResolvedValue(undefined)
    const screen = await renderScreen({ canRenew: true, expiresAt: '2020-01-31T12:00:00Z' })

    expect(screen.getByText(/^Expired on /)).toBeTruthy()
    expect(screen.queryByText(en['listings.mine.edit'])).toBeNull()
    expect(screen.queryByText(en['listings.mine.markSold'])).toBeNull()

    await fireEvent.press(screen.getByTestId('renew-listing-l-1'))

    await waitFor(() => expect(screen.getByText(en['listings.mine.renewSuccess'])).toBeTruthy(), {
      timeout: 10_000,
    })
    expect(mockRenew).toHaveBeenCalledWith('l-1')
    expect(mockList).toHaveBeenCalledTimes(2)
    expect(mockQuota).toHaveBeenCalledTimes(2)
  })

  it('translates a refused reactivation by its code', async () => {
    mockReactivate.mockRejectedValue(new ApiRequestError('LISTING_QUOTA_EXCEEDED', 'raw api text', 403))
    const screen = await renderScreen({ status: 'Sold', canReactivate: true })

    expect(screen.queryByTestId('renew-listing-l-1')).toBeNull()
    await fireEvent.press(screen.getByTestId('reactivate-listing-l-1'))

    await waitFor(() =>
      expect(screen.getByText(en['listings.create.errQuotaLimit'].replace('{{max}}', '5'))).toBeTruthy(),
      { timeout: 10_000 },
    )
    expect(mockList).toHaveBeenCalledTimes(2)
  })

  it('shows the note and edit-and-resubmit on a rejected listing only when the API allows it', async () => {
    const final = await renderScreen({ status: 'Rejected', moderationNote: 'Blurry', canResubmit: false })
    expect(final.getByText(/Blurry/)).toBeTruthy()
    expect(final.queryByTestId('edit-resubmit-l-1')).toBeNull()
    await final.unmount()

    const open = await renderScreen({ status: 'Rejected', canResubmit: true })
    await fireEvent.press(open.getByTestId('edit-resubmit-l-1'))
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/listings/create', params: { id: 'l-1' } })
  })
})

describe('listing reasons', () => {
  jest.setTimeout(30_000)
  beforeEach(() => {
    jest.clearAllMocks()
    mockQuota.mockResolvedValue({ planCode: 'free', activeListingsCount: 1, maxActiveListings: 5 })
  })

  it('tells the seller a suspended listing is under review', async () => {
    const screen = await renderScreen({ status: 'SuspendedByReports', rejectionSource: null })
    expect(screen.getByText(en['listings.reason.suspended'])).toBeTruthy()
  })

  it('shows the takedown reason as final', async () => {
    const screen = await renderScreen({ status: 'Rejected', rejectionSource: 'takedown', moderationNote: 'Fake' })
    expect(screen.getByText(en['listings.reason.takedown'])).toBeTruthy()
    expect(screen.getByText(en['listings.reason.adminNote'].replace('{{note}}', 'Fake'))).toBeTruthy()
    expect(screen.queryByTestId('edit-resubmit-l-1')).toBeNull()
    expect(screen.queryByText(en['listings.mine.edit'])).toBeNull()
    expect(screen.queryByTestId('renew-listing-l-1')).toBeNull()
    expect(screen.queryByTestId('reactivate-listing-l-1')).toBeNull()
  })
})
