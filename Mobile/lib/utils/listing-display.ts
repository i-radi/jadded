import type { ListingStatus } from '@/lib/services/listings.service'
import { deserializeListingAttributes, type AttributeFieldDef } from '@/lib/utils/listing-attributes'

/** Public Web origin used for shared listing links (no trailing slash). */
export const WEB_BASE_URL = (process.env.EXPO_PUBLIC_WEB_URL ?? 'http://localhost:3000').replace(/\/+$/, '')

/** Shared links always point at the Web listing page so OpenGraph previews render. */
export function buildListingShareUrl(listingId: string): string {
  return `${WEB_BASE_URL}/listings/${encodeURIComponent(listingId)}`
}

/** `12500` -> `12,500`; keeps up to two decimals only when the price has them. */
export function formatPriceNumber(amount: number): string {
  if (!Number.isFinite(amount)) return '0'
  const rounded = Math.round(amount * 100) / 100
  const [whole, fraction] = String(rounded).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return fraction ? `${grouped}.${fraction}` : grouped
}

export type DistanceBadge = { kind: 'same' } | { kind: 'km'; km: string }

/** `null` when the feed has no origin district, so no badge is shown. */
export function describeDistance(distanceKm: number | null | undefined): DistanceBadge | null {
  if (distanceKm === null || distanceKm === undefined || !Number.isFinite(distanceKm) || distanceKm < 0) return null
  if (distanceKm < 0.05) return { kind: 'same' }
  if (distanceKm < 1) return { kind: 'km', km: distanceKm.toFixed(1) }
  return { kind: 'km', km: String(Math.round(distanceKm)) }
}

export type SellerBadgeKind = 'individual' | 'verifiedMerchant' | 'merchant'

export function sellerBadgeKind(accountType: string, isVerifiedMerchant: boolean): SellerBadgeKind {
  if (accountType !== 'Merchant') return 'individual'
  return isVerifiedMerchant ? 'verifiedMerchant' : 'merchant'
}

export interface DisplayAttribute {
  key: string
  label: string
  /** `true` / `false` for boolean attributes so the screen can localise them. */
  value: string | boolean
}

/** Pairs the listing's `attributesJson` values with the category schema labels (falls back to the raw key). */
export function buildDisplayAttributes(
  attributesJson: string | null | undefined,
  schema: AttributeFieldDef[],
  lang: 'en' | 'ar',
): DisplayAttribute[] {
  const values = deserializeListingAttributes(attributesJson)
  const labelFor = (field: AttributeFieldDef | undefined, key: string) =>
    (lang === 'ar' ? field?.labelAr ?? field?.labelEn : field?.labelEn ?? field?.labelAr) ?? key

  const out: DisplayAttribute[] = []
  const used = new Set<string>()
  for (const field of schema) {
    const value = values[field.key]
    if (value === undefined || value === '') continue
    used.add(field.key)
    out.push({ key: field.key, label: labelFor(field, field.key), value })
  }
  for (const [key, value] of Object.entries(values)) {
    if (used.has(key) || value === '') continue
    out.push({ key, label: key, value })
  }
  return out
}

/**
 * Only in-app absolute paths are accepted as a post-login destination, so a crafted
 * deep link cannot bounce the user to another scheme or host.
 */
export function sanitizeReturnTo(raw: string | string[] | null | undefined): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('://') || value.includes('\\')) {
    return null
  }
  return value
}

export function isPastExpiry(expiresAt: string | null | undefined, now = Date.now()): boolean {
  return Boolean(expiresAt) && Date.parse(expiresAt as string) <= now
}

/** An approved listing past its expiry reads as expired even before the nightly job flips it. */
export function sellerDisplayStatus(
  status: ListingStatus,
  expiresAt: string | null | undefined,
  now = Date.now(),
): ListingStatus {
  return status === 'Approved' && isPastExpiry(expiresAt, now) ? 'Expired' : status
}
