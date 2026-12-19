import { API_BASE } from '@/lib/api/http'
import {
  createListing,
  getCategoriesTree,
  getSellerQuota,
  resolveListingMediaUrl,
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
})
