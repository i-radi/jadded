import React from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { fireEvent, render, waitFor } from '@testing-library/react-native'
import CreateListingScreen from '@/app/listings/create'
import { GeoSelectorBar } from '@/components/geo/GeoSelectorBar'
import { I18nProvider } from '@/contexts/I18nContext'
import { PublicConfigProvider } from '@/contexts/PublicConfigContext'
import { ApiRequestError } from '@/lib/api/http'
import { en } from '@/lib/i18n/en'
import { GEO_LOCATION_KEY } from '@/lib/storage/geo-location'

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)

let mockParams: { id?: string } = {}
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}))
jest.mock('@/components/AuthGuard', () => ({ AuthGuard: ({ children }: { children: React.ReactNode }) => children }))
jest.mock('@/components/auth/WhatsAppOtpModal', () => ({ WhatsAppOtpModal: () => null }))
jest.mock('@/components/geo/ComingSoonWaitlistModal', () => ({ ComingSoonWaitlistModal: () => null }))
jest.mock('@/components/listings/ListingPhotoUploader', () => {
  const React = require('react')
  const { Text } = require('react-native')
  return {
    ListingPhotoUploader: ({ onChange }: { onChange: (photos: unknown[]) => void }) =>
      React.createElement(
        Text,
        {
          testID: 'add-photos',
          onPress: () =>
            onChange([1, 2, 3].map((n) => ({ storageKey: `k${n}`, url: `/u${n}`, sortOrder: n, isCover: n === 1 }))),
        },
        'photos',
      ),
  }
})

const mockActiveGeo = jest.fn()
const mockCatalog = jest.fn()
jest.mock('@/lib/services/geo.service', () => ({
  getActiveGeo: () => mockActiveGeo(),
  getGeoCatalog: () => mockCatalog(),
}))

const mockCreate = jest.fn()
const mockManaged = jest.fn()
jest.mock('@/lib/services/listings.service', () => ({
  getSellerQuota: () => Promise.resolve(null),
  getCategoriesTree: () =>
    Promise.resolve([
      { id: 'cat', nameEn: 'Cat', nameAr: 'Cat', subcategories: [{ id: 'sub', nameEn: 'Sub', nameAr: 'Sub' }] },
    ]),
  getManagedListing: () => mockManaged(),
  createListing: (payload: unknown) => mockCreate(payload),
  updateListing: jest.fn(),
  resubmitListing: jest.fn(),
  resolveListingMediaUrl: (url: string) => url,
}))

const district = (slug: string, displayOrder: number, isActive = true) => ({
  id: `id-${slug}`,
  governorateId: 'alex',
  slug,
  nameEn: slug,
  nameAr: slug,
  isActive,
  displayOrder,
})

// Deliberately listed out of order, with names that would sort differently alphabetically.
const geo = () => [
  {
    id: 'alex',
    slug: 'alexandria',
    nameEn: 'Alexandria',
    nameAr: 'Alexandria',
    isActive: true,
    displayOrder: 1,
    districts: [district('a-general', 10), district('z-first', 1), district('m-second', 2)],
  },
]

const wrap = (node: React.ReactElement) =>
  render(
    <PublicConfigProvider initialValue={{ paidPlansEnabled: false, loading: false }}>
      <I18nProvider initialLang="en">{node}</I18nProvider>
    </PublicConfigProvider>,
  )

describe('district selection', () => {
  jest.setTimeout(30_000)
  beforeEach(async () => {
    jest.clearAllMocks()
    mockParams = {}
    mockActiveGeo.mockResolvedValue(geo())
    mockCatalog.mockResolvedValue(geo())
    await AsyncStorage.clear()
  })

  it('lists districts in display order and preselects none', async () => {
    const onChange = jest.fn()
    const screen = await wrap(<GeoSelectorBar onChange={onChange} />)
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith({ governorateId: 'alex', districtId: null, radiusKm: null }),
    )
    await fireEvent.press(screen.getByTestId('geo-selector-bar'))

    const labels = screen.getAllByText(/^(z-first|m-second|a-general)$/).map((node) => node.props.children)
    expect(labels).toEqual(['z-first', 'm-second', 'a-general'])
  })

  it.each([
    ['deleted', 'id-gone'],
    ['inactive', 'id-off'],
  ])('drops a saved district that is %s', async (_case, districtId) => {
    const catalog = geo()
    catalog[0].districts.push(district('off', 3, false))
    mockCatalog.mockResolvedValue(catalog)
    await AsyncStorage.setItem(GEO_LOCATION_KEY, JSON.stringify({ governorateId: 'alex', districtId, radiusKm: 10 }))
    const onChange = jest.fn()

    await wrap(<GeoSelectorBar onChange={onChange} />)

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith({ governorateId: 'alex', districtId: null, radiusKm: 10 }),
    )
  })

  it('requires an explicit district before publishing', async () => {
    const screen = await wrap(<CreateListingScreen />)
    await waitFor(() => expect(screen.getByTestId('district-option-z-first')).toBeTruthy(), { timeout: 10_000 })
    for (const slug of ['z-first', 'm-second', 'a-general']) {
      expect(screen.getByTestId(`district-option-${slug}`).props.accessibilityState.selected).toBe(false)
    }
    expect(screen.queryByTestId('district-error')).toBeNull()

    await fireEvent.press(screen.getByTestId('submit-listing-button'))

    expect(screen.getByTestId('district-error').props.children).toBe(en['listings.create.errDistrictRequired'])
    expect(mockCreate).not.toHaveBeenCalled()

    await fireEvent.press(screen.getByTestId('district-option-m-second'))
    expect(screen.queryByTestId('district-error')).toBeNull()
  })

  it('asks for another district when the chosen one was switched off before publishing', async () => {
    mockCreate.mockRejectedValue(new ApiRequestError('GEO_AREA_INACTIVE', 'inactive'))
    const screen = await wrap(<CreateListingScreen />)
    await waitFor(() => expect(screen.getByTestId('district-option-z-first')).toBeTruthy(), { timeout: 10_000 })

    await fireEvent.press(screen.getByTestId('add-photos'))
    const [title, description, price] = screen.getAllByDisplayValue('')
    await fireEvent.changeText(title, 'Old fridge')
    await fireEvent.changeText(description, 'Works well, two years old')
    await fireEvent.changeText(price, '500')
    await fireEvent.press(screen.getByTestId('district-option-z-first'))
    await fireEvent.press(screen.getByTestId('submit-listing-button'))

    await waitFor(() => expect(screen.getByTestId('district-error')).toBeTruthy())
    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ districtId: 'id-z-first' }))
    expect(mockActiveGeo).toHaveBeenCalledTimes(2)
  })

  it('tells the seller when the edited listing district is no longer available', async () => {
    mockParams = { id: 'l-1' }
    mockManaged.mockResolvedValue({
      id: 'l-1',
      title: 'Fridge',
      description: 'Works well, two years old',
      priceEgp: 500,
      status: 'Approved',
      condition: 'UsedGood',
      categoryId: 'sub',
      governorateId: 'alex',
      districtId: 'id-gone',
      photos: [],
    })

    const screen = await wrap(<CreateListingScreen />)

    await waitFor(
      () =>
        expect(screen.getByTestId('district-error').props.children).toBe(
          en['listings.create.errDistrictUnavailable'],
        ),
      { timeout: 10_000 },
    )
    expect(screen.getByTestId('district-option-z-first').props.accessibilityState.selected).toBe(false)
  })

  it('keeps the saved choice and leaves storage alone when the catalog fails to load', async () => {
    mockCatalog.mockRejectedValue(new Error('offline'))
    const saved = { governorateId: 'alex', districtId: 'id-z-first', radiusKm: 10 }
    await AsyncStorage.setItem(GEO_LOCATION_KEY, JSON.stringify(saved))
    const onChange = jest.fn()

    await wrap(<GeoSelectorBar onChange={onChange} />)

    await waitFor(() => expect(onChange).toHaveBeenCalledWith(saved))
    expect(await AsyncStorage.getItem(GEO_LOCATION_KEY)).toBe(JSON.stringify(saved))
  })

  it('announces the radius only when a district is selected', async () => {
    const screen = await wrap(<GeoSelectorBar />)
    await waitFor(() => expect(screen.getByText('Alexandria')).toBeTruthy())

    await fireEvent.press(screen.getByTestId('geo-selector-bar'))
    await fireEvent.press(screen.getByText('z-first'))

    expect(screen.getByText(`Alexandria · z-first (${en['geo.fullGovernorate']})`)).toBeTruthy()
  })

  it('offers a retry when the areas fail to load in the listing form', async () => {
    mockActiveGeo.mockRejectedValueOnce(new Error('offline'))
    const screen = await wrap(<CreateListingScreen />)
    await waitFor(() => expect(screen.getByTestId('geo-load-error')).toBeTruthy(), { timeout: 10_000 })

    await fireEvent.press(screen.getByTestId('geo-retry'))

    await waitFor(() => expect(screen.getByTestId('district-option-z-first')).toBeTruthy())
    expect(screen.queryByTestId('geo-load-error')).toBeNull()
    expect(screen.getByTestId('district-option-z-first').props.accessibilityState.selected).toBe(false)
  })

  it('shows no editable form until the edited listing loads', async () => {
    mockParams = { id: 'l-1' }
    mockManaged.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({
      id: 'l-1',
      title: 'Fridge',
      description: 'Works well, two years old',
      priceEgp: 500,
      status: 'Approved',
      condition: 'UsedGood',
      categoryId: 'sub',
      governorateId: 'alex',
      districtId: 'id-m-second',
      photos: [],
    })
    const screen = await wrap(<CreateListingScreen />)
    await waitFor(() => expect(screen.getByTestId('listing-load-error')).toBeTruthy(), { timeout: 10_000 })
    expect(screen.queryByTestId('submit-listing-button')).toBeNull()

    await fireEvent.press(screen.getByTestId('listing-retry'))

    await waitFor(() => expect(screen.getByDisplayValue('Fridge')).toBeTruthy(), { timeout: 10_000 })
    expect(screen.getByTestId('district-option-m-second').props.accessibilityState.selected).toBe(true)
  })
})
