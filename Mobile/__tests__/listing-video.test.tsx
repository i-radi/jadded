import React from 'react'
import { Alert, Platform } from 'react-native'
import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import * as ImagePicker from 'expo-image-picker'
import CreateListingScreen from '@/app/listings/create'
import { countActiveFilters, EMPTY_FEED_FILTERS } from '@/components/listings/FeedFilterSheet'
import { ListingCard } from '@/components/listings/ListingCard'
import { ListingVideoPlayer } from '@/components/listings/ListingVideoPlayer'
import { ListingVideoUploader } from '@/components/listings/ListingVideoUploader'
import { I18nProvider } from '@/contexts/I18nContext'
import { PublicConfigProvider } from '@/contexts/PublicConfigContext'
import { ApiRequestError } from '@/lib/api/http'
import { ar } from '@/lib/i18n/ar'
import { en } from '@/lib/i18n/en'
import { compressVideo, isVideoSupported, isVideoTooLong } from '@/lib/media/video'
import { describeApiError } from '@/lib/utils/auth-errors'
import type { PublicListingSummary } from '@/lib/services/listings.service'

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)

const mockCompress = jest.fn()
jest.mock('react-native-compressor', () => ({ Video: { compress: (...args: unknown[]) => mockCompress(...args) } }))

let mockStatusListener: ((event: { status: string }) => void) | null = null
jest.mock('expo-video', () => {
  const React = require('react')
  const { Text } = require('react-native')
  return {
    useVideoPlayer: (url: string) =>
      React.useMemo(
        () => ({
          url,
          addListener: (_name: string, listener: (event: { status: string }) => void) => {
            mockStatusListener = listener
            return { remove: () => {} }
          },
        }),
        [url],
      ),
    VideoView: ({ player }: { player: { url: string } }) =>
      React.createElement(Text, { testID: 'video-view' }, player.url),
  }
})

let mockFileSize = 1000
jest.mock('@/lib/media/compress-image', () => ({ fileSize: () => Promise.resolve(mockFileSize) }))

let mockParams: { id?: string } = {}
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}))
jest.mock('@/components/AuthGuard', () => ({ AuthGuard: ({ children }: { children: React.ReactNode }) => children }))
jest.mock('@/components/auth/WhatsAppOtpModal', () => ({ WhatsAppOtpModal: () => null }))
jest.mock('@/components/listings/ListingPhotoUploader', () => ({ ListingPhotoUploader: () => null }))
jest.mock('@/lib/services/geo.service', () => ({
  getActiveGeo: () =>
    Promise.resolve([
      { id: 'g-1', slug: 'alexandria', nameEn: 'Alex', nameAr: 'إسكندرية', districts: [{ id: 'd-1', slug: 'smouha', nameEn: 'Smouha', nameAr: 'سموحة', isActive: true }] },
    ]),
}))

const mockUpload = jest.fn()
const mockLink = jest.fn()
const mockManaged = jest.fn()
const mockUpdate = jest.fn()
jest.mock('@/lib/services/listings.service', () => ({
  LISTING_CONDITIONS: [],
  LISTING_SORTS: [],
  uploadListingVideo: (...args: unknown[]) => mockUpload(...args),
  getListingVideo: (...args: unknown[]) => mockLink(...args),
  getSellerQuota: () => Promise.resolve(null),
  getCategoriesTree: () =>
    Promise.resolve([
      {
        id: 'p-1',
        slug: 'appliances',
        nameEn: 'Appliances',
        nameAr: 'أجهزة',
        subcategories: [
          { id: 'sub-video', slug: 'fans', nameEn: 'Fans', nameAr: 'مراوح', allowsVideo: true },
          { id: 'sub-plain', slug: 'sofas', nameEn: 'Sofas', nameAr: 'كنب', allowsVideo: false },
        ],
      },
    ]),
  getManagedListing: () => mockManaged(),
  updateListing: (...args: unknown[]) => mockUpdate(...args),
  resolveListingMediaUrl: (url: string) => url,
}))

const originalOS = Platform.OS
const setOS = (os: string) => Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os })

const wrap = (node: React.ReactElement, config: object = {}) =>
  render(
    <PublicConfigProvider initialValue={{ paidPlansEnabled: false, loading: false, ...config }}>
      <I18nProvider initialLang="en">{node}</I18nProvider>
    </PublicConfigProvider>,
  )

const pick = (duration: number) =>
  (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file://raw.mov', duration }],
  })

beforeEach(() => {
  jest.clearAllMocks()
  mockParams = {}
  mockFileSize = 1000
  mockStatusListener = null
  mockCompress.mockImplementation(async () => '/tmp/out.mp4')
  mockUpload.mockResolvedValue({ videoId: 'v-1', durationSeconds: 12.4, sizeBytes: 1000 })
  mockLink.mockResolvedValue({ url: 'https://signed/1', expiresAt: '', contentType: 'video/mp4' })
  mockUpdate.mockResolvedValue({})
})

afterEach(() => setOS(originalOS))

describe('video rules', () => {
  it('allows half a second over the limit and an unknown length', () => {
    expect(isVideoTooLong(30_500, 30)).toBe(false)
    expect(isVideoTooLong(30_600, 30)).toBe(true)
    expect(isVideoTooLong(null, 30)).toBe(false)
  })

  it('compresses with the contract settings and returns a file address', async () => {
    await expect(compressVideo('file://raw.mov')).resolves.toBe('file:///tmp/out.mp4')
    expect(mockCompress.mock.calls[0][1]).toMatchObject({ compressionMethod: 'manual', maxSize: 1280, bitrate: 2_500_000 })
  })

  it('counts the video filter', () => {
    expect(countActiveFilters({ ...EMPTY_FEED_FILTERS, hasVideo: true }, null, false)).toBe(1)
  })
})

describe('ListingVideoUploader', () => {
  const uploader = (onChange = jest.fn(), config: object = {}) =>
    wrap(
      <ListingVideoUploader videoId={undefined} savedListingId={null} allowed onChange={onChange} onBusyChange={jest.fn()} />,
      config,
    )

  it('compresses, uploads and hands back the id, with the privacy warning shown', async () => {
    pick(12_000)
    const onChange = jest.fn()
    const screen = await uploader(onChange)

    expect(screen.getByTestId('video-warning')).toBeTruthy()
    await fireEvent.press(screen.getByTestId('video-pick'))

    await waitFor(() => expect(onChange).toHaveBeenCalledWith('v-1'))
    expect(mockUpload).toHaveBeenCalledWith({ uri: 'file:///tmp/out.mp4', name: 'video.mp4', type: 'video/mp4' })
    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith({ mediaTypes: ['videos'], videoMaxDuration: 30 })
  })

  it('records with the camera within the configured length', async () => {
    const screen = await uploader(jest.fn(), { videoMaxSeconds: 20 })
    await fireEvent.press(screen.getByTestId('video-record'))
    await waitFor(() =>
      expect(ImagePicker.launchCameraAsync).toHaveBeenCalledWith({ mediaTypes: ['videos'], videoMaxDuration: 20 }),
    )
  })

  it('refuses a long video before compressing', async () => {
    pick(45_000)
    const screen = await uploader()
    await fireEvent.press(screen.getByTestId('video-pick'))

    await waitFor(() => expect(screen.getByTestId('video-upload-error')).toBeTruthy())
    expect(mockCompress).not.toHaveBeenCalled()
    expect(mockUpload).not.toHaveBeenCalled()
  })

  it('refuses a result over the size limit', async () => {
    pick(10_000)
    mockFileSize = 26 * 1024 * 1024
    const screen = await uploader()
    await fireEvent.press(screen.getByTestId('video-pick'))

    await waitFor(() => expect(screen.getByText(en['video.tooLarge'].replace('{{mb}}', '25'))).toBeTruthy())
    expect(mockUpload).not.toHaveBeenCalled()
  })

  it.each([
    ['VIDEO_UPLOAD_LIMIT', 'video.err.limit'],
    ['VIDEO_UPLOAD_BUSY', 'video.err.busy'],
    ['VIDEO_UNREADABLE', 'video.err.unreadable'],
  ] as const)('explains %s', async (code, key) => {
    pick(10_000)
    mockUpload.mockRejectedValue(new ApiRequestError(code, 'raw'))
    const screen = await uploader()
    await fireEvent.press(screen.getByTestId('video-pick'))

    await waitFor(() => expect(screen.getByText(en[key])).toBeTruthy())
  })

  it('is hidden on the web and in Expo Go', async () => {
    setOS('web')
    expect(isVideoSupported()).toBe(false)
    expect((await uploader()).queryByTestId('video-uploader')).toBeNull()
    expect((await wrap(<ListingVideoPlayer listingId="l-1" />)).queryByTestId('video-play')).toBeNull()

    setOS(originalOS)
    const constants = jest.requireMock('expo-constants') as { executionEnvironment?: string }
    constants.executionEnvironment = 'storeClient'
    expect(isVideoSupported()).toBe(false)
    delete constants.executionEnvironment
  })
})

describe('ListingVideoPlayer', () => {
  it('asks for the address only on tap, and again once when it fails', async () => {
    mockLink
      .mockResolvedValueOnce({ url: 'https://signed/1' })
      .mockResolvedValueOnce({ url: 'https://signed/2' })
    const screen = await wrap(<ListingVideoPlayer listingId="l-1" />)
    expect(mockLink).not.toHaveBeenCalled()

    await fireEvent.press(screen.getByTestId('video-play'))
    await waitFor(() => expect(screen.getByText('https://signed/1')).toBeTruthy())

    await act(async () => mockStatusListener?.({ status: 'error' }))
    await waitFor(() => expect(screen.getByText('https://signed/2')).toBeTruthy())

    await act(async () => mockStatusListener?.({ status: 'error' }))
    await waitFor(() => expect(screen.getByTestId('video-error')).toBeTruthy())
    expect(mockLink).toHaveBeenCalledTimes(2)
  })
})

describe('video badge', () => {
  it('shows on a card with a video only', async () => {
    const item = { id: 'l-1', title: 'x', priceEgp: 1, condition: 'UsedGood', sellerAccountType: 'Individual' }
    const card = (hasVideo: boolean) =>
      render(
        <I18nProvider initialLang="ar">
          <ListingCard item={{ ...item, hasVideo } as PublicListingSummary} onPress={jest.fn()} onToggleFavorite={jest.fn()} />
        </I18nProvider>,
      )
    expect((await card(true)).getByText(ar['video.badge'])).toBeTruthy()
    expect((await card(false)).queryByText(ar['video.badge'])).toBeNull()
  })
})

describe('listing form payload', () => {
  jest.setTimeout(30_000)

  const editing = async (over: object = {}) => {
    mockParams = { id: 'l-1' }
    mockManaged.mockResolvedValue({
      id: 'l-1',
      title: 'Desk fan',
      description: 'Works well, two years old',
      priceEgp: 500,
      status: 'Approved',
      condition: 'UsedGood',
      categoryId: 'sub-video',
      districtId: 'd-1',
      photos: [1, 2, 3].map((n) => ({ storageKey: `k${n}`, url: `u${n}`, sortOrder: n, isCover: n === 1 })),
      hasVideo: true,
      ...over,
    })
    const screen = await wrap(<CreateListingScreen />)
    await waitFor(() => expect(screen.getByTestId('submit-listing-button')).toBeTruthy(), { timeout: 10_000 })
    return screen
  }
  const save = async (screen: Awaited<ReturnType<typeof editing>>) => {
    await fireEvent.press(screen.getByTestId('submit-listing-button'))
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled())
    return mockUpdate.mock.calls[0][1] as { videoId?: string | null }
  }
  const answerDialog = (label: string) =>
    jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      buttons?.find((button) => button.text === label)?.onPress?.()
    })

  it('leaves videoId out when the video was not touched', async () => {
    const screen = await editing()
    expect('videoId' in (await save(screen))).toBe(false)
  })

  it('sends null after the seller removes the video', async () => {
    answerDialog(en['video.remove'])
    const screen = await editing()
    await fireEvent.press(screen.getByTestId('video-remove'))

    expect((await save(screen)).videoId).toBeNull()
  })

  it('sends the new id after a replacement', async () => {
    pick(10_000)
    const screen = await editing()
    await fireEvent.press(screen.getByTestId('video-pick'))
    await waitFor(() => expect(screen.getByTestId('video-ready')).toBeTruthy())

    expect((await save(screen)).videoId).toBe('v-1')
  })

  it.each(['en', 'ar'] as const)('has a message for a stale video (%s)', (lang) => {
    const messages = lang === 'en' ? en : ar
    expect(describeApiError(new ApiRequestError('VIDEO_NOT_FOUND', 'raw'), (key) => messages[key])).toBe(
      messages['video.err.notFound'],
    )
  })

  it('drops a video the server no longer has, so the next save succeeds', async () => {
    pick(10_000)
    mockUpdate.mockRejectedValueOnce(new ApiRequestError('VIDEO_NOT_FOUND', 'raw'))
    const screen = await editing()
    await fireEvent.press(screen.getByTestId('video-pick'))
    await waitFor(() => expect(screen.getByTestId('video-ready')).toBeTruthy())

    expect((await save(screen)).videoId).toBe('v-1')
    await waitFor(() => expect(screen.getByText(en['video.err.notFound'])).toBeTruthy())
    expect(screen.queryByTestId('video-ready')).toBeNull()

    await fireEvent.press(screen.getByTestId('submit-listing-button'))
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(2))
    expect('videoId' in (mockUpdate.mock.calls[1][1] as object)).toBe(false)
  })

  it('warns before moving to a category without video, and clears it', async () => {
    const screen = await editing()

    answerDialog(en['common.cancel'])
    await fireEvent.press(screen.getByText('Sofas'))
    expect(screen.getByTestId('video-pick')).toBeTruthy()

    answerDialog(en['video.categoryConfirm'])
    await fireEvent.press(screen.getByText('Sofas'))
    await waitFor(() => expect(screen.queryByTestId('video-uploader')).toBeNull())

    expect((await save(screen)).videoId).toBeNull()
  })

  it('shows the seller why an admin removed the video', async () => {
    const screen = await editing({ hasVideo: false, videoRemovedReason: 'Shows a person' })
    expect(screen.getByTestId('video-removed-reason')).toBeTruthy()
  })
})
