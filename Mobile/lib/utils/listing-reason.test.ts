import { listingReason } from './listing-reason'

describe('listingReason', () => {
  const rejected = { status: 'Rejected' as const, moderationNote: 'Why' }

  it.each([
    ['moderation', 'listings.reason.moderation', 'listings.mine.moderationNote'],
    ['takedown', 'listings.reason.takedown', 'listings.reason.adminNote'],
    ['reports', 'listings.reason.reports', 'listings.reason.note'],
    ['ban', 'listings.reason.ban', null],
  ] as const)('explains a %s rejection', (rejectionSource, textKey, noteKey) => {
    expect(listingReason({ ...rejected, rejectionSource })).toEqual({ textKey, noteKey })
  })

  it('falls back on canResubmit when the source is missing', () => {
    expect(listingReason({ ...rejected, canResubmit: true })?.textKey).toBe('listings.reason.moderation')
    expect(listingReason({ ...rejected, canResubmit: false })?.textKey).toBe('listings.reason.final')
  })

  it('explains a suspension with no note and ignores other statuses', () => {
    expect(listingReason({ status: 'SuspendedByReports' })).toEqual({
      textKey: 'listings.reason.suspended',
      noteKey: null,
    })
    expect(listingReason({ status: 'NeedsRevision', moderationNote: 'x' })).toBeNull()
  })
})
