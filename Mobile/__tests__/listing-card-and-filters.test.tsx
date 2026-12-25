import React from 'react'
import { fireEvent, render } from '@testing-library/react-native'
import {
  countActiveFilters,
  EMPTY_FEED_FILTERS,
  FeedFilterSheet,
  isPriceRangeValid,
  parsePriceInput,
} from '@/components/listings/FeedFilterSheet'
import { ListingCard } from '@/components/listings/ListingCard'
import { I18nProvider } from '@/contexts/I18nContext'
import { PublicConfigProvider } from '@/contexts/PublicConfigContext'
import { ar } from '@/lib/i18n/ar'
import type { CategoryTreeItem, PublicListingSummary } from '@/lib/services/listings.service'

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)

const item: PublicListingSummary = {
  id: 'l-1',
  title: 'غسالة توشيبا',
  priceEgp: 4500,
  isNegotiable: false,
  condition: 'UsedGood',
  hasDelivery: false,
  isFeatured: true,
  categoryId: 'cat-1',
  categoryNameAr: 'غسالات',
  categoryNameEn: 'Washers',
  governorateId: 'gov-1',
  districtId: 'dist-1',
  districtNameAr: 'سموحة',
  districtNameEn: 'Smouha',
  coverPhotoUrl: null,
  distanceKm: 4.2,
  sellerAccountType: 'Individual',
  sellerIsVerifiedMerchant: false,
  isFavorite: false,
  createdAt: '2026-06-15T12:00:00Z',
}

const arWrapper = ({ children }: { children: React.ReactNode }) => (
  <PublicConfigProvider initialValue={{ paidPlansEnabled: true }}>
    <I18nProvider initialLang="ar">{children}</I18nProvider>
  </PublicConfigProvider>
)
const enWrapper = ({ children }: { children: React.ReactNode }) => <I18nProvider initialLang="en">{children}</I18nProvider>

describe('ListingCard', () => {
  it('renders price, Arabic district, seller badge, featured marker and the distance badge', async () => {
    const { getByText, getByTestId } = await render(
      <ListingCard item={item} onPress={jest.fn()} onToggleFavorite={jest.fn()} />,
      { wrapper: arWrapper },
    )

    expect(getByText('غسالة توشيبا')).toBeTruthy()
    expect(getByText('4,500 ج.م')).toBeTruthy()
    expect(getByText('سموحة')).toBeTruthy()
    expect(getByText('فرد — من بيت لبيت')).toBeTruthy()
    expect(getByText(ar['discovery.featured'])).toBeTruthy()
    expect(getByText('~4 كم منك')).toBeTruthy()
    expect(getByTestId('listing-distance-l-1')).toBeTruthy()
  })

  it('shows the verified merchant badge and no distance badge without an origin district', async () => {
    const { getByText, queryByTestId } = await render(
      <ListingCard
        item={{ ...item, sellerAccountType: 'Merchant', sellerIsVerifiedMerchant: true, distanceKm: null }}
        onPress={jest.fn()}
        onToggleFavorite={jest.fn()}
      />,
      { wrapper: arWrapper },
    )

    expect(getByText('تاجر موثّق')).toBeTruthy()
    expect(queryByTestId('listing-distance-l-1')).toBeNull()
  })

  it('reports card and heart presses separately', async () => {
    const onPress = jest.fn()
    const onToggleFavorite = jest.fn()
    const { getByTestId } = await render(
      <ListingCard item={item} onPress={onPress} onToggleFavorite={onToggleFavorite} />,
      { wrapper: enWrapper },
    )

    await fireEvent.press(getByTestId('listing-fav-l-1'))
    expect(onToggleFavorite).toHaveBeenCalledWith(item)
    expect(onPress).not.toHaveBeenCalled()

    await fireEvent.press(getByTestId('listing-card-l-1'))
    expect(onPress).toHaveBeenCalledWith(item)
  })
})

describe('feed filter helpers', () => {
  it('parsePriceInput and isPriceRangeValid enforce non-negative min <= max', () => {
    expect(parsePriceInput('')).toBeNull()
    expect(parsePriceInput(' 250 ')).toBe(250)
    expect(Number.isNaN(parsePriceInput('abc'))).toBe(true)
    expect(Number.isNaN(parsePriceInput('-5'))).toBe(true)

    expect(isPriceRangeValid({ minPrice: '', maxPrice: '' })).toBe(true)
    expect(isPriceRangeValid({ minPrice: '100', maxPrice: '100' })).toBe(true)
    expect(isPriceRangeValid({ minPrice: '500', maxPrice: '100' })).toBe(false)
    expect(isPriceRangeValid({ minPrice: 'x', maxPrice: '' })).toBe(false)
  })

  it('countActiveFilters ignores the radius when no district is chosen', () => {
    expect(countActiveFilters(EMPTY_FEED_FILTERS, null, true)).toBe(0)
    expect(countActiveFilters(EMPTY_FEED_FILTERS, 10, false)).toBe(0)
    expect(countActiveFilters(EMPTY_FEED_FILTERS, 10, true)).toBe(1)
    expect(
      countActiveFilters(
        { parentCategoryId: 'c', subcategoryId: null, condition: 'LikeNew', minPrice: '1', maxPrice: '', sort: 'nearest', hasVideo: false },
        0,
        true,
      ),
    ).toBe(4)
  })
})

describe('FeedFilterSheet', () => {
  const categories: CategoryTreeItem[] = [
    { id: 'cat-parent', slug: 'appliances', nameEn: 'Appliances', nameAr: 'أجهزة', subcategories: [] },
  ]

  it('applies the chosen category, condition, price range and radius', async () => {
    const onApply = jest.fn()
    const { getByTestId } = await render(
      <FeedFilterSheet
        visible
        categories={categories}
        filters={EMPTY_FEED_FILTERS}
        radiusKm={null}
        hasDistrict
        onApply={onApply}
        onClose={jest.fn()}
      />,
      { wrapper: enWrapper },
    )

    await fireEvent.press(getByTestId('filter-category-appliances'))
    await fireEvent.press(getByTestId('filter-condition-NeedsMaintenance'))
    await fireEvent.changeText(getByTestId('filter-min-price'), '100')
    await fireEvent.changeText(getByTestId('filter-max-price'), '900')
    await fireEvent.press(getByTestId('filter-radius-10'))
    await fireEvent.press(getByTestId('filter-apply'))

    expect(onApply).toHaveBeenCalledWith(
      {
        parentCategoryId: 'cat-parent',
        subcategoryId: null,
        condition: 'NeedsMaintenance',
        minPrice: '100',
        maxPrice: '900',
        sort: 'nearest',
        hasVideo: false,
      },
      10,
    )
  })

  it('disables the radius chips without a district and blocks an inverted price range', async () => {
    const onApply = jest.fn()
    const { getByTestId, queryByTestId } = await render(
      <FeedFilterSheet
        visible
        categories={categories}
        filters={EMPTY_FEED_FILTERS}
        radiusKm={null}
        hasDistrict={false}
        onApply={onApply}
        onClose={jest.fn()}
      />,
      { wrapper: enWrapper },
    )

    expect(getByTestId('filter-radius-10').props.accessibilityState.disabled).toBe(true)

    await fireEvent.changeText(getByTestId('filter-min-price'), '900')
    await fireEvent.changeText(getByTestId('filter-max-price'), '100')
    expect(queryByTestId('filter-price-error')).toBeTruthy()

    await fireEvent.press(getByTestId('filter-apply'))
    expect(onApply).not.toHaveBeenCalled()
  })
})

describe('feed sorting', () => {
  const sheet = (filters = EMPTY_FEED_FILTERS, onApply = jest.fn()) =>
    render(
      <I18nProvider initialLang="en">
        <FeedFilterSheet
          visible
          categories={[]}
          filters={filters}
          radiusKm={null}
          hasDistrict={false}
          onApply={onApply}
          onClose={jest.fn()}
        />
      </I18nProvider>,
    )

  it('applies the chosen sort, which does not count as a filter', async () => {
    const onApply = jest.fn()
    const screen = await sheet(EMPTY_FEED_FILTERS, onApply)

    await fireEvent.press(screen.getByTestId('filter-sort-price_desc'))
    await fireEvent.press(screen.getByTestId('filter-apply'))

    expect(onApply).toHaveBeenCalledWith({ ...EMPTY_FEED_FILTERS, sort: 'price_desc' }, null)
    expect(countActiveFilters({ ...EMPTY_FEED_FILTERS, sort: 'newest' }, null, false)).toBe(0)
  })

  it('reset goes back to nearest first', async () => {
    const onApply = jest.fn()
    const screen = await sheet({ ...EMPTY_FEED_FILTERS, sort: 'newest' }, onApply)

    await fireEvent.press(screen.getByTestId('filter-reset'))
    await fireEvent.press(screen.getByTestId('filter-apply'))

    expect(onApply).toHaveBeenCalledWith(EMPTY_FEED_FILTERS, null)
  })
})
