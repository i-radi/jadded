import type { TranslationKey } from '@/lib/i18n/en'
import type { ListingStatus, RejectionSource } from '@/lib/services/listings.service'

export interface ListingReasonInput {
  status: ListingStatus
  rejectionSource?: RejectionSource | null
  moderationNote?: string | null
  canResubmit?: boolean
}

export interface ListingReason {
  textKey: TranslationKey
  /** Translation key that wraps the note, or `null` when no note is shown. */
  noteKey: TranslationKey | null
}

/** Why a listing is rejected or paused, for its seller. `null` for every other status. */
export function listingReason(listing: ListingReasonInput): ListingReason | null {
  const note = (key: TranslationKey) => (listing.moderationNote?.trim() ? key : null)

  if (listing.status === 'SuspendedByReports') {
    return { textKey: 'listings.reason.suspended', noteKey: note('listings.reason.note') }
  }
  if (listing.status !== 'Rejected') return null

  switch (listing.rejectionSource ?? (listing.canResubmit ? 'moderation' : null)) {
    case 'moderation':
      return { textKey: 'listings.reason.moderation', noteKey: note('listings.mine.moderationNote') }
    case 'takedown':
      return { textKey: 'listings.reason.takedown', noteKey: note('listings.reason.adminNote') }
    case 'reports':
      return { textKey: 'listings.reason.reports', noteKey: note('listings.reason.note') }
    case 'ban':
      return { textKey: 'listings.reason.ban', noteKey: null }
    default:
      return { textKey: 'listings.reason.final', noteKey: note('listings.reason.note') }
  }
}
