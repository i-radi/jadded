import { getActiveGeo, getGeoCatalog, joinGeoWaitlist } from '@/lib/services/geo.service'

describe('geo.service', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    jest.clearAllMocks()
  })

  afterAll(() => {
    global.fetch = originalFetch
  })

  it('getGeoCatalog fetches /api/geo/catalog without auth header', async () => {
    const catalog = [{ id: 'gov-1', slug: 'alexandria', nameEn: 'Alexandria', nameAr: 'الإسكندرية', isActive: true, districts: [] }]
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers(),
      text: async () => JSON.stringify({ success: true, data: catalog }),
    } as unknown as Response)

    const result = await getGeoCatalog()
    expect(result).toEqual(catalog)
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/geo/catalog')
    expect(init.method).toBe('GET')
    expect(init.headers.Authorization).toBeUndefined()
  })

  it('getActiveGeo fetches /api/geo/active without auth header', async () => {
    const active = [{ id: 'gov-1', slug: 'alexandria', nameEn: 'Alexandria', nameAr: 'الإسكندرية', isActive: true, districts: [] }]
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers(),
      text: async () => JSON.stringify({ success: true, data: active }),
    } as unknown as Response)

    const result = await getActiveGeo()
    expect(result).toEqual(active)
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/geo/active')
    expect(init.method).toBe('GET')
    expect(init.headers.Authorization).toBeUndefined()
  })

  it('joinGeoWaitlist posts to /api/geo/waitlist and returns JoinGeoWaitlistResponse', async () => {
    const responseData = { id: 'w-1', governorateId: 'gov-2', districtId: null, alreadyJoined: false }
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 201,
      headers: new Headers(),
      text: async () => JSON.stringify({ success: true, data: responseData }),
    } as unknown as Response)

    const result = await joinGeoWaitlist({ governorateId: 'gov-2', phoneNumber: '01012345678' })
    expect(result).toEqual(responseData)
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/geo/waitlist'),
      expect.objectContaining({ method: 'POST' })
    )
  })
})
