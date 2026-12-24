import {
  buildDisplayAttributes,
  buildListingShareUrl,
  describeDistance,
  formatPriceNumber,
  sanitizeReturnTo,
  sellerBadgeKind,
  WEB_BASE_URL,
} from '@/lib/utils/listing-display'

describe('listing-display utils', () => {
  it('buildListingShareUrl points at the Web listing page', () => {
    expect(buildListingShareUrl('abc-123')).toBe(`${WEB_BASE_URL}/listings/abc-123`)
    expect(WEB_BASE_URL.endsWith('/')).toBe(false)
  })

  it('formatPriceNumber groups thousands', () => {
    expect(formatPriceNumber(950)).toBe('950')
    expect(formatPriceNumber(12500)).toBe('12,500')
    expect(formatPriceNumber(1234567.5)).toBe('1,234,567.5')
  })

  it('describeDistance hides the badge without an origin and rounds like "~4 km"', () => {
    expect(describeDistance(null)).toBeNull()
    expect(describeDistance(undefined)).toBeNull()
    expect(describeDistance(0)).toEqual({ kind: 'same' })
    expect(describeDistance(0.4)).toEqual({ kind: 'km', km: '0.4' })
    expect(describeDistance(4.2)).toEqual({ kind: 'km', km: '4' })
  })

  it('sellerBadgeKind maps account type and verification', () => {
    expect(sellerBadgeKind('Individual', false)).toBe('individual')
    expect(sellerBadgeKind('Merchant', true)).toBe('verifiedMerchant')
    expect(sellerBadgeKind('Merchant', false)).toBe('merchant')
  })

  it('buildDisplayAttributes labels values from the schema and keeps unknown keys', () => {
    const schema = [
      { key: 'brand', labelEn: 'Brand', labelAr: 'الماركة' },
      { key: 'inverter', labelEn: 'Inverter', labelAr: 'انفرتر', type: 'boolean' },
      { key: 'unused', labelEn: 'Unused' },
    ]
    const json = JSON.stringify({ brand: 'Toshiba', inverter: true, capacity: 16 })

    expect(buildDisplayAttributes(json, schema, 'ar')).toEqual([
      { key: 'brand', label: 'الماركة', value: 'Toshiba' },
      { key: 'inverter', label: 'انفرتر', value: true },
      { key: 'capacity', label: 'capacity', value: '16' },
    ])
    expect(buildDisplayAttributes('not json', schema, 'en')).toEqual([])
  })

  it('sanitizeReturnTo accepts only in-app paths', () => {
    expect(sanitizeReturnTo('/listings/abc')).toBe('/listings/abc')
    expect(sanitizeReturnTo(['/(tabs)/favorites'])).toBe('/(tabs)/favorites')
    expect(sanitizeReturnTo('https://evil.example/x')).toBeNull()
    expect(sanitizeReturnTo('//evil.example')).toBeNull()
    expect(sanitizeReturnTo('/x?next=https://evil.example')).toBeNull()
    expect(sanitizeReturnTo(undefined)).toBeNull()
  })
})
