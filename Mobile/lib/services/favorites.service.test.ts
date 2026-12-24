import { ApiRequestError } from '@/lib/api/http'
import { addFavorite, listFavorites, removeFavorite, setFavorite } from '@/lib/services/favorites.service'

function mockJson(status: number, body: unknown) {
  return jest.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(),
    text: async () => (body === null ? '' : JSON.stringify(body)),
  } as unknown as Response)
}

describe('favorites.service', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    jest.clearAllMocks()
  })

  afterAll(() => {
    global.fetch = originalFetch
  })

  it('listFavorites fetches /api/favorites with page and pageSize', async () => {
    const page = { items: [], page: 2, pageSize: 10, totalCount: 0 }
    global.fetch = mockJson(200, { success: true, data: page })

    const res = await listFavorites({ page: 2, pageSize: 10 })

    expect(res).toEqual(page)
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/favorites?page=2&pageSize=10')
    expect(init.method).toBe('GET')
  })

  it('addFavorite posts to /api/favorites/{listingId} and returns the toggle state', async () => {
    global.fetch = mockJson(200, { success: true, data: { listingId: 'l-1', isFavorite: true } })

    const res = await addFavorite('l-1')

    expect(res).toEqual({ listingId: 'l-1', isFavorite: true })
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toMatch(/\/api\/favorites\/l-1$/)
    expect(init.method).toBe('POST')
  })

  it('removeFavorite sends DELETE and tolerates the empty 204 answer', async () => {
    global.fetch = mockJson(204, null)

    await expect(removeFavorite('l-1')).resolves.toBeUndefined()
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toMatch(/\/api\/favorites\/l-1$/)
    expect(init.method).toBe('DELETE')
  })

  it('setFavorite picks POST or DELETE from the wanted state', async () => {
    global.fetch = mockJson(200, { success: true, data: { listingId: 'l-2', isFavorite: true } })
    await setFavorite('l-2', true)
    expect((global.fetch as jest.Mock).mock.calls[0][1].method).toBe('POST')

    global.fetch = mockJson(204, null)
    await setFavorite('l-2', false)
    expect((global.fetch as jest.Mock).mock.calls[0][1].method).toBe('DELETE')
  })

  it('addFavorite surfaces LISTING_NOT_FOUND as ApiRequestError', async () => {
    global.fetch = mockJson(404, { success: false, error: { code: 'LISTING_NOT_FOUND', message: 'Listing not found.' } })

    await expect(addFavorite('gone')).rejects.toMatchObject({ code: 'LISTING_NOT_FOUND' })
    await expect(addFavorite('gone')).rejects.toBeInstanceOf(ApiRequestError)
  })
})
