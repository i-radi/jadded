import { API_BASE } from '@/lib/api/http'
import {
  createListing,
  deleteListing,
  getCategoriesTree,
  getManagedListing,
  getPublicListing,
  getSellerQuota,
  listMyListings,
  listPublicListings,
  markListingSold,
  reportListing,
  resolveListingMediaUrl,
  resubmitListing,
  revealListingContact,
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

    const timer = jest.spyOn(global, 'setTimeout')
    const result = await uploadListingMedia([
      { uri: 'file:///tmp/photo.jpg', name: 'photo.jpg', type: 'image/jpeg' },
    ])
    expect(timer).toHaveBeenCalledWith(expect.any(Function), 120_000)
    timer.mockRestore()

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

  describe('public discovery (Sprint 6)', () => {
    const mockOk = (data: unknown, status = 200) =>
      jest.fn().mockResolvedValue({
        ok: true,
        status,
        headers: new Headers(),
        text: async () => JSON.stringify({ success: true, data }),
      } as unknown as Response)

    const mockFail = (status: number, code: string) =>
      jest.fn().mockResolvedValue({
        ok: false,
        status,
        headers: new Headers(),
        text: async () => JSON.stringify({ success: false, error: { code, message: code } }),
      } as unknown as Response)

    const queryOf = (url: string) => new URL(url).searchParams

    it('listPublicListings sends every filter as a query param on GET /api/listings', async () => {
      const page = { items: [], page: 2, pageSize: 20, totalCount: 0 }
      global.fetch = mockOk(page)

      const res = await listPublicListings({
        governorateId: 'gov-1',
        districtId: 'dist-1',
        radiusKm: 0,
        categoryId: 'cat-1',
        condition: 'NeedsMaintenance',
        minPrice: 0,
        maxPrice: 5000,
        individualsOnly: true,
        search: '  fridge  ',
        page: 2,
        pageSize: 20,
      })

      expect(res).toEqual(page)
      const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
      expect(init.method).toBe('GET')
      expect(new URL(url).pathname).toBe('/api/listings')
      const q = queryOf(url)
      expect(q.get('governorateId')).toBe('gov-1')
      expect(q.get('districtId')).toBe('dist-1')
      expect(q.get('radiusKm')).toBe('0')
      expect(q.get('categoryId')).toBe('cat-1')
      expect(q.get('condition')).toBe('NeedsMaintenance')
      expect(q.get('minPrice')).toBe('0')
      expect(q.get('maxPrice')).toBe('5000')
      expect(q.get('individualsOnly')).toBe('true')
      expect(q.get('search')).toBe('fridge')
      expect(q.get('page')).toBe('2')
      expect(q.get('pageSize')).toBe('20')
    })

    it('listPublicListings omits empty filters, and radiusKm when there is no origin district', async () => {
      global.fetch = mockOk({ items: [], page: 1, pageSize: 20, totalCount: 0 })

      await listPublicListings({
        governorateId: 'gov-1',
        districtId: null,
        radiusKm: 10,
        condition: null,
        minPrice: null,
        individualsOnly: false,
        search: '   ',
        page: 1,
      })

      const q = queryOf((global.fetch as jest.Mock).mock.calls[0][0])
      expect([...q.keys()].sort()).toEqual(['governorateId', 'page'])
    })

    it('listPublicListings works with no params so the API can default to Alexandria', async () => {
      global.fetch = mockOk({ items: [], page: 1, pageSize: 20, totalCount: 0 })

      await listPublicListings()

      expect((global.fetch as jest.Mock).mock.calls[0][0]).toMatch(/\/api\/listings$/)
    })

    it('listPublicListings sends a sort only when it is not the default', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers(),
        text: async () => JSON.stringify({ success: true, data: { items: [] } }),
      } as unknown as Response)

      await listPublicListings({ sort: 'price_asc' })
      await listPublicListings({ sort: 'nearest' })
      await listPublicListings({ hasVideo: true })

      const urls = (global.fetch as jest.Mock).mock.calls.map((call) => String(call[0]))
      expect(urls[0]).toContain('sort=price_asc')
      expect(urls[1]).not.toContain('sort=')
      expect(urls[1]).not.toContain('hasVideo')
      expect(urls[2]).toContain('hasVideo=true')
    })

    it('listPublicListings caps search at 100 characters', async () => {
      global.fetch = mockOk({ items: [], page: 1, pageSize: 20, totalCount: 0 })

      await listPublicListings({ search: 'a'.repeat(150) })

      expect(queryOf((global.fetch as jest.Mock).mock.calls[0][0]).get('search')).toHaveLength(100)
    })

    it('getPublicListing fetches GET /api/listings/{id}', async () => {
      const detail = { id: 'l-9', title: 'Sofa', photos: [], viewCount: 4, isFavorite: false, isOwner: false }
      global.fetch = mockOk(detail)

      const res = await getPublicListing('l-9')

      expect(res).toEqual(detail)
      const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
      expect(url).toMatch(/\/api\/listings\/l-9$/)
      expect(init.method).toBe('GET')
    })

    it('revealListingContact posts the channel and returns the phone and WhatsApp link', async () => {
      const contact = {
        channel: 'whatsapp',
        phoneNumber: '+201012345678',
        whatsAppUrl: 'https://wa.me/201012345678?text=hi',
      }
      global.fetch = mockOk(contact)

      const res = await revealListingContact('l-9', 'whatsapp')

      expect(res).toEqual(contact)
      const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
      expect(url).toMatch(/\/api\/listings\/l-9\/contact-reveal$/)
      expect(init.method).toBe('POST')
      expect(JSON.parse(init.body)).toEqual({ channel: 'whatsapp' })
    })

    it.each([
      [401, 'CONTACT_AUTH_REQUIRED'],
      [429, 'RATE_LIMITED'],
      [409, 'SELLER_CONTACT_UNAVAILABLE'],
      [404, 'LISTING_NOT_FOUND'],
    ])('revealListingContact surfaces HTTP %i as ApiRequestError code %s', async (status, code) => {
      global.fetch = mockFail(status, code)

      await expect(revealListingContact('l-9', 'phone')).rejects.toMatchObject({
        name: 'ApiRequestError',
        code,
      })
    })
  })
})
