import React from 'react'
import { fireEvent, render, waitFor } from '@testing-library/react-native'
import * as ImagePicker from 'expo-image-picker'
import AccountScreen from '@/app/(tabs)/account'
import { getInitials, UserAvatar } from '@/components/ui/UserAvatar'
import { I18nProvider } from '@/contexts/I18nContext'
import { API_BASE, ApiRequestError } from '@/lib/api/http'
import { ar } from '@/lib/i18n/ar'
import { en } from '@/lib/i18n/en'

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() }
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
}))

const mockUpdateUser = jest.fn()
const mockSession = { accessToken: 'a', refreshToken: 'r', expiresAt: 0 }
jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ session: mockSession, loading: false, signOut: jest.fn(), updateUser: mockUpdateUser }),
}))

jest.mock('@/components/auth/WhatsAppOtpModal', () => ({
  WhatsAppOtpModal: () => null,
}))

const mockCompress = jest.fn()
jest.mock('@/lib/media/compress-image', () => ({
  compressImage: (...args: unknown[]) => mockCompress(...args),
}))

const mockGetMe = jest.fn()
const mockUploadAvatar = jest.fn()
const mockRemoveAvatar = jest.fn()
jest.mock('@/lib/services/auth.service', () => ({
  getMe: (...args: unknown[]) => mockGetMe(...args),
  uploadAvatar: (...args: unknown[]) => mockUploadAvatar(...args),
  removeAvatar: (...args: unknown[]) => mockRemoveAvatar(...args),
  deleteMyAccount: jest.fn(),
}))

const profile = {
  id: 'u-1',
  fullName: 'Mona Ali',
  email: 'mona@jadded.eg',
  role: 'User',
  roles: ['User'],
  avatarUrl: null as string | null,
}

const pickedAsset = {
  uri: 'file:///tmp/me.png',
  fileName: 'me.png',
  mimeType: 'image/png',
  fileSize: 1024,
  width: 400,
  height: 400,
}

const launchLibrary = ImagePicker.launchImageLibraryAsync as jest.Mock
const requestPermission = ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock

const wrapper = ({ children }: { children: React.ReactNode }) => <I18nProvider initialLang="en">{children}</I18nProvider>

describe('UserAvatar', () => {
  it('builds initials from the first two words', () => {
    expect(getInitials('Mona Ali Hassan')).toBe('MA')
    expect(getInitials('  mona ')).toBe('M')
    expect(getInitials('منى علي')).toBe('مع')
    expect(getInitials('')).toBe('?')
    expect(getInitials(null)).toBe('?')
  })

  it('shows initials without a photo and resolves relative photo URLs against the API base', async () => {
    const initials = await render(<UserAvatar name="Mona Ali" testID="av" />)
    expect(initials.getByTestId('av-initials').props.children).toBe('MA')

    const relative = await render(<UserAvatar name="Mona Ali" avatarUrl="/api/auth/avatars/u1/a.jpg" testID="av" />)
    expect(relative.getByTestId('av').props.source).toEqual({ uri: `${API_BASE}/api/auth/avatars/u1/a.jpg` })

    const absolute = await render(<UserAvatar name="Mona Ali" avatarUrl="https://cdn.example/a.jpg" testID="av" />)
    expect(absolute.getByTestId('av').props.source).toEqual({ uri: 'https://cdn.example/a.jpg' })
  })

  it('falls back to initials when the photo fails to load', async () => {
    const { getByTestId } = await render(<UserAvatar name="Mona Ali" avatarUrl="https://cdn.example/x.jpg" testID="av" />)

    await fireEvent(getByTestId('av'), 'error')

    expect(getByTestId('av-initials').props.children).toBe('MA')
  })
})

describe('AccountScreen avatar actions', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockGetMe.mockResolvedValue(profile)
    mockUpdateUser.mockResolvedValue(undefined)
    mockCompress.mockResolvedValue({ uri: 'file:///cache/me.jpg', name: 'me.jpg', type: 'image/jpeg' })
    requestPermission.mockResolvedValue({ granted: true, status: 'granted' })
    launchLibrary.mockResolvedValue({ canceled: false, assets: [pickedAsset] })
  })

  it('shows initials and no remove action when there is no photo', async () => {
    const { getByTestId, queryByTestId } = await render(<AccountScreen />, { wrapper })

    await waitFor(() => expect(getByTestId('account-avatar-initials').props.children).toBe('MA'))
    expect(getByTestId('avatar-change-button')).toBeTruthy()
    expect(queryByTestId('avatar-remove-button')).toBeNull()
  })

  it('uploads the picked photo, shows it and updates the signed-in user', async () => {
    const updated = { ...profile, avatarUrl: '/api/auth/avatars/u1/new.png' }
    mockUploadAvatar.mockResolvedValue(updated)
    const { getByTestId } = await render(<AccountScreen />, { wrapper })
    await waitFor(() => expect(getByTestId('avatar-change-button')).toBeTruthy())

    await fireEvent.press(getByTestId('avatar-change-button'))

    await waitFor(() =>
      expect(mockUploadAvatar).toHaveBeenCalledWith({ uri: 'file:///cache/me.jpg', name: 'me.jpg', type: 'image/jpeg' }),
    )
    await waitFor(() =>
      expect(getByTestId('account-avatar').props.source).toEqual({ uri: `${API_BASE}/api/auth/avatars/u1/new.png` }),
    )
    expect(mockUpdateUser).toHaveBeenCalledWith(updated)
    expect(getByTestId('avatar-remove-button')).toBeTruthy()
  })

  it('does nothing when the picker is cancelled', async () => {
    launchLibrary.mockResolvedValue({ canceled: true, assets: [] })
    const { getByTestId, queryByTestId } = await render(<AccountScreen />, { wrapper })
    await waitFor(() => expect(getByTestId('avatar-change-button')).toBeTruthy())

    await fireEvent.press(getByTestId('avatar-change-button'))

    await waitFor(() => expect(launchLibrary).toHaveBeenCalledTimes(1))
    expect(mockUploadAvatar).not.toHaveBeenCalled()
    expect(queryByTestId('avatar-error')).toBeNull()
  })

  it('shows a translated message when photo permission is denied', async () => {
    requestPermission.mockResolvedValue({ granted: false, status: 'denied' })
    const { getByTestId } = await render(<AccountScreen />, { wrapper })
    await waitFor(() => expect(getByTestId('avatar-change-button')).toBeTruthy())

    await fireEvent.press(getByTestId('avatar-change-button'))

    await waitFor(() =>
      expect(getByTestId('avatar-error').props.children).toBe(en['account.avatar.permissionDenied']),
    )
    expect(launchLibrary).not.toHaveBeenCalled()
  })

  it('compresses a large photo instead of rejecting it', async () => {
    launchLibrary.mockResolvedValue({ canceled: false, assets: [{ ...pickedAsset, fileSize: 12 * 1024 * 1024 }] })
    mockUploadAvatar.mockResolvedValue(profile)
    const { getByTestId } = await render(<AccountScreen />, { wrapper })
    await waitFor(() => expect(getByTestId('avatar-change-button')).toBeTruthy())

    await fireEvent.press(getByTestId('avatar-change-button'))

    await waitFor(() => expect(mockUploadAvatar).toHaveBeenCalledTimes(1))
    expect(launchLibrary).toHaveBeenCalledWith(expect.objectContaining({ exif: false }))
  })

  it('shows a message and uploads nothing when the photo cannot be processed', async () => {
    mockCompress.mockRejectedValue(new Error('decode'))
    const { getByTestId } = await render(<AccountScreen />, { wrapper })
    await waitFor(() => expect(getByTestId('avatar-change-button')).toBeTruthy())

    await fireEvent.press(getByTestId('avatar-change-button'))

    await waitFor(() => expect(getByTestId('avatar-error').props.children).toBe(en['account.avatar.processFailed']))
    expect(mockUploadAvatar).not.toHaveBeenCalled()
  })

  it.each([
    ['FILE_TOO_LARGE', en['account.avatar.fileTooLarge']],
    ['INVALID_FILE_TYPE', en['account.avatar.invalidFileType']],
    ['INTERNAL_ERROR', en['account.avatar.uploadFailed']],
  ])('maps upload error %s to a translated message', async (code, message) => {
    mockUploadAvatar.mockRejectedValue(new ApiRequestError(code, 'server text'))
    const { getByTestId } = await render(<AccountScreen />, { wrapper })
    await waitFor(() => expect(getByTestId('avatar-change-button')).toBeTruthy())

    await fireEvent.press(getByTestId('avatar-change-button'))

    await waitFor(() => expect(getByTestId('avatar-error').props.children).toBe(message))
    expect(mockUpdateUser).not.toHaveBeenCalled()
  })

  it('removes the photo, falls back to initials and updates the signed-in user', async () => {
    mockGetMe.mockResolvedValue({ ...profile, avatarUrl: 'https://cdn.example/old.jpg' })
    const cleared = { ...profile, avatarUrl: null }
    mockRemoveAvatar.mockResolvedValue(cleared)
    const { getByTestId, queryByTestId } = await render(<AccountScreen />, { wrapper })
    await waitFor(() => expect(getByTestId('avatar-remove-button')).toBeTruthy())
    expect(getByTestId('account-avatar').props.source).toEqual({ uri: 'https://cdn.example/old.jpg' })

    await fireEvent.press(getByTestId('avatar-remove-button'))

    await waitFor(() => expect(queryByTestId('avatar-remove-button')).toBeNull())
    expect(mockRemoveAvatar).toHaveBeenCalledTimes(1)
    expect(mockUpdateUser).toHaveBeenCalledWith(cleared)
    expect(getByTestId('account-avatar-initials').props.children).toBe('MA')
  })

  it('shows a translated message when removing fails and keeps the photo', async () => {
    mockGetMe.mockResolvedValue({ ...profile, avatarUrl: 'https://cdn.example/old.jpg' })
    mockRemoveAvatar.mockRejectedValue(new ApiRequestError('INTERNAL_ERROR', 'server text'))
    const { getByTestId } = await render(<AccountScreen />, { wrapper })
    await waitFor(() => expect(getByTestId('avatar-remove-button')).toBeTruthy())

    await fireEvent.press(getByTestId('avatar-remove-button'))

    await waitFor(() => expect(getByTestId('avatar-error').props.children).toBe(en['account.avatar.removeFailed']))
    expect(getByTestId('account-avatar').props.source).toEqual({ uri: 'https://cdn.example/old.jpg' })
  })
})

describe('AccountScreen language switch', () => {
  it('switches the app language while signed in', async () => {
    mockGetMe.mockResolvedValue(profile)
    const { getByTestId, getByText } = await render(<AccountScreen />, { wrapper })

    await fireEvent.press(getByTestId('account-language-button'))

    expect(getByText(ar['account.legalTitle'])).toBeTruthy()
  })
})
