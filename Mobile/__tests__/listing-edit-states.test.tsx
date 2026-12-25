import React from 'react'
import { fireEvent, render, waitFor } from '@testing-library/react-native'
import CreateListingScreen from '@/app/listings/create'
import { I18nProvider } from '@/contexts/I18nContext'
import { PublicConfigProvider } from '@/contexts/PublicConfigContext'
import { en } from '@/lib/i18n/en'

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)

let mockParams: { id?: string } = {}
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}))
jest.mock('@/components/AuthGuard', () => ({ AuthGuard: ({ children }: { children: React.ReactNode }) => children }))
jest.mock('@/components/auth/WhatsAppOtpModal', () => ({ WhatsAppOtpModal: () => null }))
jest.mock('@/components/listings/ListingPhotoUploader', () => {
  const React = require('react')
  const { Text } = require('react-native')
  return {
    ListingPhotoUploader: ({ onBusyChange }: { onBusyChange: (busy: boolean) => void }) =>
      React.createElement(Text, { testID: 'start-upload', onPress: () => onBusyChange(true) }, 'photos'),
  }
})
jest.mock('@/lib/services/geo.service', () => ({ getActiveGeo: () => Promise.resolve([]) }))

const mockManaged = jest.fn()
jest.mock('@/lib/services/listings.service', () => ({
  getSellerQuota: () => Promise.resolve(null),
  getCategoriesTree: () => Promise.resolve([]),
  getManagedListing: () => mockManaged(),
  resolveListingMediaUrl: (url: string) => url,
}))

const listing = (over: Record<string, unknown>) => ({
  id: 'l-1',
  title: 'Fridge',
  description: 'Works well, two years old',
  priceEgp: 500,
  status: 'Approved',
  condition: 'UsedGood',
  categoryId: 'sub',
  districtId: 'd-1',
  photos: [],
  ...over,
})

const open = async (over?: Record<string, unknown>) => {
  mockParams = over ? { id: 'l-1' } : {}
  if (over) mockManaged.mockResolvedValue(listing(over))
  const screen = await render(
    <PublicConfigProvider initialValue={{ paidPlansEnabled: false, loading: false }}>
      <I18nProvider initialLang="en">
        <CreateListingScreen />
      </I18nProvider>
    </PublicConfigProvider>,
  )
  return screen
}

describe('listing form states', () => {
  jest.setTimeout(30_000)

  it('cannot be submitted while photos are uploading', async () => {
    const screen = await open({ status: 'NeedsRevision', canResubmit: true })
    await waitFor(() => expect(screen.getByTestId('start-upload')).toBeTruthy(), { timeout: 10_000 })

    await fireEvent.press(screen.getByTestId('start-upload'))

    expect(screen.getAllByText(en['listings.create.waitingForPhotos'])).toHaveLength(2)
    for (const id of ['submit-listing-button', 'resubmit-listing-button']) {
      expect(screen.getByTestId(id).props.accessibilityState.disabled).toBe(true)
    }
  })

  it('shows a final rejection read-only with its reason', async () => {
    const screen = await open({ status: 'Rejected', rejectionSource: 'takedown', canResubmit: false })
    await waitFor(() => expect(screen.getByText(en['listings.reason.takedown'])).toBeTruthy(), { timeout: 10_000 })

    expect(screen.getByTestId('listing-read-only')).toBeTruthy()
    expect(screen.queryByTestId('submit-listing-button')).toBeNull()
    expect(screen.queryByDisplayValue('Fridge')).toBeNull()
  })

  it('shows a listing suspended by reports read-only with its explanation and no save', async () => {
    const screen = await open({ status: 'SuspendedByReports', canResubmit: false })
    await waitFor(() => expect(screen.getByText(en['listings.reason.suspended'])).toBeTruthy(), { timeout: 10_000 })

    expect(screen.getByTestId('listing-read-only')).toBeTruthy()
    expect(screen.queryByTestId('submit-listing-button')).toBeNull()
    expect(screen.queryByTestId('resubmit-listing-button')).toBeNull()
    expect(screen.queryByText(en['listings.create.saveChanges'])).toBeNull()
    expect(screen.queryByDisplayValue('Fridge')).toBeNull()
  })

  it('shows the reviewer note on a listing that needs revision', async () => {
    const screen = await open({ status: 'NeedsRevision', canResubmit: true, moderationNote: 'Add a clearer photo' })

    await waitFor(() => expect(screen.getByText(/Add a clearer photo/)).toBeTruthy(), { timeout: 10_000 })
    expect(screen.getByTestId('submit-listing-button')).toBeTruthy()
  })
})
