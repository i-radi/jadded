import { API_BASE } from '@/lib/api/http'
import { resolveListingMediaUrl, uploadListingMedia } from '@/lib/services/listings.service'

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
})
