import React from 'react'
import { Linking, Share } from 'react-native'
import { fireEvent, render, waitFor } from '@testing-library/react-native'
import ListingDetailScreen from '@/app/listings/[id]'
import { I18nProvider } from '@/contexts/I18nContext'
import { API_BASE, ApiRequestError } from '@/lib/api/http'
import { en } from '@/lib/i18n/en'
import { buildListingShareUrl } from '@/lib/utils/listing-display'

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  canGoBack: jest.fn(() => true),
  dismissTo: jest.fn(),
}
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ id: 'l-1' }),
}))

const mockUseAuth = jest.fn()
jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}))

const mockGetPublicListing = jest.fn()
const mockRevealListingContact = jest.fn()
jest.mock('@/lib/services/listings.service', () => ({
  ...jest.requireActual('@/lib/services/listings.service'),
  getPublicListing: (...args: unknown[]) => mockGetPublicListing(...args),
  revealListingContact: (...args: unknown[]) => mockRevealListingContact(...args),
  getCategoriesTree: jest.fn().mockResolvedValue([
    {
      id: 'cat-parent',
      slug: 'appliances',
      nameEn: 'Appliances',
      nameAr: 'أجهزة',
      subcategories: [
        {
          id: 'cat-1',
          slug: 'fridges',
          nameEn: 'Fridges',
          nameAr: 'ثلاجات',
          attributeSchemaJson: JSON.stringify([{ key: 'brand', labelEn: 'Brand', labelAr: 'الماركة' }]),
        },
      ],
    },
  ]),
}))

const mockSetFavorite = jest.fn()
jest.mock('@/lib/services/favorites.service', () => ({
  setFavorite: (...args: unknown[]) => mockSetFavorite(...args),
}))

const detail = {
  id: 'l-1',
  title: 'Toshiba Fridge',
  description: 'Clean fridge in Smouha',
  priceEgp: 12500,
  isNegotiable: true,
  condition: 'NeedsMaintenance',
  defectDescription: 'Door seal needs replacing',
  hasDelivery: false,
  isFeatured: false,
  attributesJson: '{"brand":"Toshiba"}',
  categoryId: 'cat-1',
  categoryNameAr: 'ثلاجات',
  categoryNameEn: 'Fridges',
  governorateId: 'gov-1',
  governorateNameAr: 'الإسكندرية',
  governorateNameEn: 'Alexandria',
  districtId: 'dist-1',
  districtNameAr: 'سموحة',
  districtNameEn: 'Smouha',
  photos: [
    { id: 'p-2', url: '/api/listings/media/b.jpg', sortOrder: 1, isCover: false },
    { id: 'p-1', url: 'https://cdn.example/a.jpg', sortOrder: 0, isCover: true },
  ],
  seller: {
    id: 'u-2',
    displayName: 'Mona',
    accountType: 'Individual',
    showroomName: null,
    isVerifiedMerchant: false,
    memberSince: '2026-01-10T00:00:00Z',
  },
  viewCount: 7,
  isFavorite: false,
  isOwner: false,
  createdAt: '2026-06-15T12:00:00Z',
  approvedAt: '2026-06-15T13:00:00Z',
}

const wrapper = ({ children }: { children: React.ReactNode }) => <I18nProvider initialLang="en">{children}</I18nProvider>

const loginHref = { pathname: '/(auth)/login', params: { returnTo: '/listings/l-1' } }

describe('ListingDetailScreen', () => {
  let openURL: jest.SpyInstance

  beforeEach(() => {
    jest.clearAllMocks()
    mockGetPublicListing.mockResolvedValue(detail)
    mockUseAuth.mockReturnValue({ session: { accessToken: 'tok' }, loading: false })
    openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
  })

  afterEach(() => {
    openURL.mockRestore()
  })

  it('shows the condition card, attributes, seller badge, view count and safety banner', async () => {
    const { getByText, getByTestId, queryByTestId } = await render(<ListingDetailScreen />, { wrapper })

    await waitFor(() => expect(getByText('Toshiba Fridge')).toBeTruthy())
    expect(mockGetPublicListing).toHaveBeenCalledTimes(1)
    expect(mockGetPublicListing).toHaveBeenCalledWith('l-1')
    expect(getByText('12,500 EGP')).toBeTruthy()
    expect(getByText(en['listings.create.condition.NeedsMaintenance'])).toBeTruthy()
    expect(getByText('Door seal needs replacing')).toBeTruthy()
    await waitFor(() => expect(getByText('Brand')).toBeTruthy())
    expect(getByText('Toshiba')).toBeTruthy()
    expect(getByText(en['discovery.seller.individual'])).toBeTruthy()
    expect(getByTestId('detail-view-count').props.children).toBe('7 views')
    expect(getByText(en['detail.safetyTip'])).toBeTruthy()
    expect(getByTestId('detail-gallery').props.data.map((p: { id: string }) => p.id)).toEqual(['p-1', 'p-2'])
    expect(queryByTestId('detail-revealed-phone')).toBeNull()
  })

  it('shows seller initials when the seller has no photo', async () => {
    const { getByTestId } = await render(<ListingDetailScreen />, { wrapper })

    await waitFor(() => expect(getByTestId('detail-seller-avatar-initials').props.children).toBe('M'))
  })

  it('shows the resolved seller photo when avatarUrl is set', async () => {
    mockGetPublicListing.mockResolvedValue({
      ...detail,
      seller: { ...detail.seller, avatarUrl: '/api/auth/avatars/u2/a.webp' },
    })
    const { getByTestId } = await render(<ListingDetailScreen />, { wrapper })
    await waitFor(() =>
      expect(getByTestId('detail-seller-avatar').props.source).toEqual({
        uri: `${API_BASE}/api/auth/avatars/u2/a.webp`,
      }),
    )
  })

  it('sends a guest to login with a return path instead of calling contact-reveal', async () => {
    mockUseAuth.mockReturnValue({ session: null, loading: false })
    const { getByTestId } = await render(<ListingDetailScreen />, { wrapper })
    await waitFor(() => expect(getByTestId('detail-whatsapp')).toBeTruthy())

    await fireEvent.press(getByTestId('detail-whatsapp'))

    expect(mockRevealListingContact).not.toHaveBeenCalled()
    expect(mockRouter.push).toHaveBeenCalledWith(loginHref)

    await fireEvent.press(getByTestId('detail-favorite'))
    expect(mockSetFavorite).not.toHaveBeenCalled()
    expect(mockRouter.push).toHaveBeenCalledTimes(2)
  })

  it('opens the WhatsApp link returned by contact-reveal', async () => {
    mockRevealListingContact.mockResolvedValue({
      channel: 'whatsapp',
      phoneNumber: '+201012345678',
      whatsAppUrl: 'https://wa.me/201012345678?text=hello',
    })
    const { getByTestId } = await render(<ListingDetailScreen />, { wrapper })
    await waitFor(() => expect(getByTestId('detail-whatsapp')).toBeTruthy())

    await fireEvent.press(getByTestId('detail-whatsapp'))

    await waitFor(() => expect(openURL).toHaveBeenCalledWith('https://wa.me/201012345678?text=hello'))
    expect(mockRevealListingContact).toHaveBeenCalledWith('l-1', 'whatsapp')
    expect(getByTestId('detail-revealed-phone')).toBeTruthy()
  })

  it('dials the revealed number for the phone channel', async () => {
    mockRevealListingContact.mockResolvedValue({
      channel: 'phone',
      phoneNumber: '+201012345678',
      whatsAppUrl: 'https://wa.me/201012345678?text=hello',
    })
    const { getByTestId } = await render(<ListingDetailScreen />, { wrapper })
    await waitFor(() => expect(getByTestId('detail-call')).toBeTruthy())

    await fireEvent.press(getByTestId('detail-call'))

    await waitFor(() => expect(openURL).toHaveBeenCalledWith('tel:+201012345678'))
    expect(mockRevealListingContact).toHaveBeenCalledWith('l-1', 'phone')
  })

  it.each([
    ['RATE_LIMITED', en['detail.errRateLimited']],
    ['SELLER_CONTACT_UNAVAILABLE', en['detail.errContactUnavailable']],
  ])('shows a localized message for %s', async (code, message) => {
    mockRevealListingContact.mockRejectedValue(new ApiRequestError(code, 'server text'))
    const { getByTestId } = await render(<ListingDetailScreen />, { wrapper })
    await waitFor(() => expect(getByTestId('detail-call')).toBeTruthy())

    await fireEvent.press(getByTestId('detail-call'))

    await waitFor(() => expect(getByTestId('detail-contact-error').props.children).toBe(message))
    expect(openURL).not.toHaveBeenCalled()
  })

  it('routes to login when the API answers CONTACT_AUTH_REQUIRED', async () => {
    mockRevealListingContact.mockRejectedValue(new ApiRequestError('CONTACT_AUTH_REQUIRED', 'Sign in'))
    const { getByTestId } = await render(<ListingDetailScreen />, { wrapper })
    await waitFor(() => expect(getByTestId('detail-call')).toBeTruthy())

    await fireEvent.press(getByTestId('detail-call'))

    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith(loginHref))
  })

  it('shares the Web listing URL', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never)
    const { getByTestId } = await render(<ListingDetailScreen />, { wrapper })
    await waitFor(() => expect(getByTestId('detail-share')).toBeTruthy())

    await fireEvent.press(getByTestId('detail-share'))

    await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
    expect(JSON.stringify(share.mock.calls[0][0])).toContain(buildListingShareUrl('l-1'))
    share.mockRestore()
  })

  it('toggles the favorite heart optimistically for a signed-in user', async () => {
    mockSetFavorite.mockResolvedValue(undefined)
    const { getByTestId } = await render(<ListingDetailScreen />, { wrapper })
    await waitFor(() => expect(getByTestId('detail-favorite')).toBeTruthy())

    await fireEvent.press(getByTestId('detail-favorite'))

    await waitFor(() => expect(mockSetFavorite).toHaveBeenCalledWith('l-1', true))
    expect(getByTestId('detail-favorite').props.accessibilityState.selected).toBe(true)
  })

  it('hides contact actions on the owner\'s own listing', async () => {
    mockGetPublicListing.mockResolvedValue({ ...detail, isOwner: true })
    const { getByText, queryByTestId } = await render(<ListingDetailScreen />, { wrapper })

    await waitFor(() => expect(getByText(en['detail.ownListing'])).toBeTruthy())
    expect(queryByTestId('detail-call')).toBeNull()
    expect(queryByTestId('detail-report')).toBeNull()
  })

  it('shows a not-available state for LISTING_NOT_FOUND', async () => {
    mockGetPublicListing.mockRejectedValue(new ApiRequestError('LISTING_NOT_FOUND', 'gone'))
    const { getByTestId } = await render(<ListingDetailScreen />, { wrapper })

    await waitFor(() =>
      expect(getByTestId('detail-state-message').props.children).toBe(en['discovery.errListingGone']),
    )
  })
})
