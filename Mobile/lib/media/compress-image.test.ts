import { ImageManipulator } from 'expo-image-manipulator'
import {
  compressImage,
  encodeUnderLimit,
  ImageProcessingError,
  jpegFileName,
  MAX_IMAGE_BYTES,
  QUALITY_STEPS,
  resizeForMaxEdge,
} from './compress-image'

const manipulate = ImageManipulator.manipulate as jest.Mock

const fakeContext = (width: number, height: number) => {
  const image = {
    width,
    height,
    saveAsync: jest.fn().mockResolvedValue({ uri: 'file:///cache/out.jpg' }),
    release: jest.fn(),
  }
  const context = { resize: jest.fn(), renderAsync: jest.fn().mockResolvedValue(image) }
  context.resize.mockReturnValue(context)
  return { context, image }
}

const mockFileSize = (size: number) => {
  global.fetch = jest.fn().mockResolvedValue({ blob: async () => ({ size }) }) as unknown as typeof fetch
}

describe('resizeForMaxEdge', () => {
  it('limits the longest edge and leaves small images alone', () => {
    expect(resizeForMaxEdge(4000, 3000)).toEqual({ width: 1600 })
    expect(resizeForMaxEdge(3000, 4000)).toEqual({ height: 1600 })
    expect(resizeForMaxEdge(1600, 900)).toBeNull()
  })
})

describe('encodeUnderLimit', () => {
  it('steps quality down until the file is under the limit', async () => {
    const encode = jest.fn(async (q: number) => `q${q}`)
    const sizes = [MAX_IMAGE_BYTES * 2, MAX_IMAGE_BYTES, MAX_IMAGE_BYTES - 1]
    const uri = await encodeUnderLimit(encode, async () => sizes.shift() as number)
    expect(uri).toBe(`q${QUALITY_STEPS[2]}`)
    expect(encode).toHaveBeenCalledTimes(3)
  })

  it('returns the smallest pass when no quality gets under the limit', async () => {
    const encode = jest.fn(async (q: number) => `q${q}`)
    await expect(encodeUnderLimit(encode, async () => MAX_IMAGE_BYTES)).resolves.toBe(
      `q${QUALITY_STEPS[QUALITY_STEPS.length - 1]}`,
    )
    expect(encode).toHaveBeenCalledTimes(QUALITY_STEPS.length)
  })

  it('accepts the first compression pass when the size cannot be read', async () => {
    const encode = jest.fn(async (q: number) => `q${q}`)
    const unreadable = async () => {
      throw new Error('no fetch for file://')
    }
    await expect(encodeUnderLimit(encode, unreadable)).resolves.toBe(`q${QUALITY_STEPS[0]}`)
    expect(encode).toHaveBeenCalledTimes(1)
  })
})

describe('compressImage', () => {
  const originalFetch = global.fetch
  beforeEach(() => manipulate.mockReset())
  afterAll(() => {
    global.fetch = originalFetch
  })

  it('resizes a large image and returns a JPEG', async () => {
    const first = fakeContext(4000, 3000)
    const second = fakeContext(1600, 1200)
    manipulate.mockReturnValueOnce(first.context).mockReturnValueOnce(second.context)
    mockFileSize(1000)

    await expect(compressImage({ uri: 'file:///a.heic', fileName: 'IMG_1.HEIC' }, 'photo')).resolves.toEqual({
      uri: 'file:///cache/out.jpg',
      name: 'IMG_1.jpg',
      type: 'image/jpeg',
    })
    expect(second.context.resize).toHaveBeenCalledWith({ width: 1600 })
    expect(second.image.saveAsync).toHaveBeenCalledWith({ compress: 0.85, format: 'jpeg' })
  })

  it('keeps the photo when reading the output size fails', async () => {
    manipulate.mockReturnValueOnce(fakeContext(800, 600).context)
    global.fetch = jest.fn().mockRejectedValue(new Error('unsupported')) as unknown as typeof fetch

    await expect(compressImage({ uri: 'file:///a.jpg' }, 'photo')).resolves.toMatchObject({
      uri: 'file:///cache/out.jpg',
    })
  })

  it('reports an undecodable file as a processing error', async () => {
    manipulate.mockReturnValue({ renderAsync: jest.fn().mockRejectedValue(new Error('decode')) })
    await expect(compressImage({ uri: 'file:///bad' }, 'photo')).rejects.toBeInstanceOf(ImageProcessingError)
  })

  it('names files with a fallback', () => {
    expect(jpegFileName(null, 'photo-1')).toBe('photo-1.jpg')
    expect(jpegFileName('a.b.png', 'x')).toBe('a.b.jpg')
  })
})
