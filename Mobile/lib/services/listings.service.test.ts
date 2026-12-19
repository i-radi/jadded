import { API_BASE } from '@/lib/api/http'
import {
  createListing,
  deleteListing,
  getCategoriesTree,
  getManagedListing,
  getSellerQuota,
  listMyListings,
  markListingSold,
  reportListing,
  resolveListingMediaUrl,
  resubmitListing,
  updateListing,
  uploadListingMedia,
} from '@/lib/services/listings.service'

describe('listings.service', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    jest.clearAllMocks()
  })

  afterAll(() => {
    global.fetch = originalFetch
  })

  it('resolveListingMediaUrl prepends API_BASE for relative /api/... paths and preserves https:// URLs', () => {
    expect(resolveListingMediaUrl('/api/listings/media/abc.jpg')).toBe(
      `${API_BASE}/api/listings/media/abc.jpg`
    )
    expect(resolveListingMediaUrl('https://cdn.jadded.eg/listings/abc.jpg')).toBe(
      'https://cdn.jadded.eg/listings/abc.jpg'
    )
  })

  it('uploadListingMedia posts FormData under files and returns uploaded file items', async () => {
    const responseData = {
      files: [
        {
          storageKey: 'listings/u1/img1.jpg',
          url: 'https://cdn.jadded.eg/listings/u1/img1.jpg',
          contentType: 'image/jpeg',
          sizeBytes: 1234,
        },
      ],
    }

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 201,
      headers: new Headers(),
      text: async () => JSON.stringify({ success: true, data: responseData }),
    } as unknown as Response)

    const result = await uploadListingMedia([
      { uri: 'file:///tmp/photo.jpg', name: 'photo.jpg', type: 'image/jpeg' },
    ])

    expect(result).toEqual(responseData)
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/listings/media')
    expect(init.method).toBe('POST')
    expect(init.body).toBeInstanceOf(FormData)
  })

  it('createListing posts to /api/listings with X-Idempotency-Key header', async () => {
    const detail = {
      id: 'l-1',
      title: 'Toshiba Fridge',
      description: 'Clean fridge in Smouha',
      priceEgp: 2500,
      status: 'PendingReview',
      condition: 'UsedGood',
      categoryId: 'cat-1',
      districtId: 'dist-1',
      photos: [],
      createdAt: '2026-06-15T12:00:00Z',
    }
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 201,
      headers: new Headers(),
      text: async () => JSON.stringify({ success: true, data: detail }),
    } as unknown as Response)

    const res = await createListing(
      {
        title: 'Toshiba Fridge',
        description: 'Clean fridge in Smouha',
        priceEgp: 2500,
        categoryId: 'cat-1',
        districtId: 'dist-1',
        isNegotiable: true,
        hasDelivery: false,
        condition: 'UsedGood',
        attributesJson: '{"brand":"Toshiba"}',
        photos: [],
      },
      'idem-123'
    )

    expect(res.id).toBe('l-1')
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/listings')
    expect(init.method).toBe('POST')
    expect(init.headers['X-Idempotency-Key']).toBe('idem-123')
  })

  it('getSellerQuota fetches /api/listings/quota', async () => {
    const quota = { planCode: 'Starter', maxActiveListings: 1, activeListingsCount: 0, remainingSlots: 1, listingDurationDays: 30 }
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers(),
      text: async () => JSON.stringify({ success: true, data: quota }),
    } as unknown as Response)

    const res = await getSellerQuota()
    expect(res).toEqual(quota)
    expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('/api/listings/quota'), expect.objectContaining({ method: 'GET' }))
  })

  it('getCategoriesTree fetches /api/categories without auth header', async () => {
    const tree = [{ id: 'c-1', slug: 'appliances', nameEn: 'Appliances', nameAr: 'أجهزة', subcategories: [] }]
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers(),
      text: async () => JSON.stringify({ success: true, data: tree }),
    } as unknown as Response)

    const res = await getCategoriesTree()
    expect(res).toEqual(tree)
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/categories')
    expect(init.headers.Authorization).toBeUndefined()
  })

  it('listMyListings, getManagedListing, updateListing, markListingSold, resubmitListing, and deleteListing call expected endpoints', async () => {
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers(),
      text: async () => JSON.stringify({ success: true, data: { items: [], totalCount: 0, page: 1, pageSize: 20, totalPages: 0 } }),
    } as unknown as Response)
    global.fetch = mockFetch

    await listMyListings({ page: 1, pageSize: 10, status: 'Approved', search: 'Fridge' })
    expect((mockFetch.mock.calls[0][0] as string)).toContain('/api/listings/mine')

    await getManagedListing('l-1')
    expect((mockFetch.mock.calls[1][0] as string)).toContain('/api/listings/l-1/manage')

    await updateListing('l-1', {
      title: 'Updated Fridge',
      description: 'Clean fridge in Smouha',
      priceEgp: 2200,
      categoryId: 'cat-1',
      districtId: 'dist-1',
      isNegotiable: true,
      hasDelivery: false,
      condition: 'UsedGood',
      attributesJson: '{"brand":"Toshiba"}',
      photos: [],
    })
    expect((mockFetch.mock.calls[2][0] as string)).toContain('/api/listings/l-1')
    expect(mockFetch.mock.calls[2][1].method).toBe('PUT')

    await markListingSold('l-1')
    expect((mockFetch.mock.calls[3][0] as string)).toContain('/api/listings/l-1/mark-sold')
    expect(mockFetch.mock.calls[3][1].method).toBe('POST')

    await resubmitListing('l-1')
    expect((mockFetch.mock.calls[4][0] as string)).toContain('/api/listings/l-1/resubmit')
    expect(mockFetch.mock.calls[4][1].method).toBe('POST')

    await deleteListing('l-1')
    expect((mockFetch.mock.calls[5][0] as string)).toContain('/api/listings/l-1')
    expect(mockFetch.mock.calls[5][1].method).toBe('DELETE')
  })

  it('reportListing posts to /api/listings/{id}/reports and returns report summary', async () => {
    const reportRes = { id: 'rep-1', listingId: 'l-1', status: 'Open', autoHidden: false, openReportsCount: 1 }
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 201,
      headers: new Headers(),
      text: async () => JSON.stringify({ success: true, data: reportRes }),
    } as unknown as Response)

    const res = await reportListing('l-1', { reason: 'FakePrice', details: 'Misleading price' })
    expect(res).toEqual(reportRes)
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/listings/l-1/reports'),
      expect.objectContaining({ method: 'POST' })
    )
  })
})
