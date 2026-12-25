import React from 'react'
import { fireEvent, render, waitFor } from '@testing-library/react-native'
import * as ImagePicker from 'expo-image-picker'
import { ListingPhotoUploader } from '@/components/listings/ListingPhotoUploader'
import { I18nProvider } from '@/contexts/I18nContext'
import { en } from '@/lib/i18n/en'

const mockCompress = jest.fn()
jest.mock('@/lib/media/compress-image', () => ({
  compressImage: (...args: unknown[]) => mockCompress(...args),
}))

const mockUpload = jest.fn()
jest.mock('@/lib/services/listings.service', () => ({
  uploadListingMedia: (...args: unknown[]) => mockUpload(...args),
  resolveListingMediaUrl: (url: string) => url,
}))

const launchLibrary = ImagePicker.launchImageLibraryAsync as jest.Mock
const asset = (name: string) => ({ uri: `file:///${name}`, fileName: name, fileSize: 12 * 1024 * 1024 })
const jpeg = (name: string) => ({ uri: `file:///cache/${name}`, name, type: 'image/jpeg' })

describe('ListingPhotoUploader', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    launchLibrary.mockResolvedValue({ canceled: false, assets: [asset('a'), asset('b'), asset('c')] })
    mockUpload.mockResolvedValue({ files: [] })
  })

  const pick = async (onBusyChange = jest.fn()) => {
    const screen = await render(<ListingPhotoUploader photos={[]} onChange={jest.fn()} onBusyChange={onBusyChange} />, {
      wrapper: ({ children }) => <I18nProvider initialLang="en">{children}</I18nProvider>,
    })
    await fireEvent.press(screen.getByTestId('pick-library-button'))
    return screen
  }

  it('uploads the compressed files in picked order, however large the originals', async () => {
    mockCompress.mockImplementation(async (a: { fileName: string }) => jpeg(a.fileName))
    await pick()

    await waitFor(() => expect(mockUpload).toHaveBeenCalledWith([jpeg('a'), jpeg('b'), jpeg('c')]))
    expect(launchLibrary).toHaveBeenCalledWith(expect.objectContaining({ exif: false }))
  })

  it('reports busy from picking until the upload finishes', async () => {
    mockCompress.mockImplementation(async (a: { fileName: string }) => jpeg(a.fileName))
    let finish: (value: { files: [] }) => void = () => {}
    mockUpload.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const onBusyChange = jest.fn()
    // The press resolves only when its handler does, and the upload is still pending here.
    const picking = pick(onBusyChange)

    await waitFor(() => expect(mockUpload).toHaveBeenCalled())
    expect(onBusyChange.mock.calls).toEqual([[true]])

    finish({ files: [] })
    await picking
    await waitFor(() => expect(onBusyChange).toHaveBeenLastCalledWith(false))
  })

  it('skips a file that cannot be processed and says so', async () => {
    mockCompress.mockImplementation(async (a: { fileName: string }) => {
      if (a.fileName === 'b') throw new Error('decode')
      return jpeg(a.fileName)
    })
    const screen = await pick()

    await waitFor(() => expect(mockUpload).toHaveBeenCalledWith([jpeg('a'), jpeg('c')]))
    expect(screen.getByText(en['listings.photos.processFailed'].replace('{{count}}', '1'))).toBeTruthy()
  })
})
