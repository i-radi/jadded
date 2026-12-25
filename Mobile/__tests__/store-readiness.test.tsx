import React from 'react'
import { Alert, I18nManager, Linking, Platform, Text, TouchableOpacity } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import { reloadAppAsync } from 'expo'
import * as AppleAuthentication from 'expo-apple-authentication'
import BlockedUsersScreen from '@/app/account/blocked'
import EditProfileScreen from '@/app/account/edit'
import ListingDetailScreen from '@/app/listings/[id]'
import MyListingsScreen from '@/app/listings/mine'
import { DeleteAccountCard } from '@/components/account/DeleteAccountCard'
import { DialogHost } from '@/components/ui/DialogHost'
import { ForceUpdateGate } from '@/components/update/ForceUpdateGate'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'
import { I18nProvider, useI18n } from '@/contexts/I18nContext'
import { PublicConfigProvider } from '@/contexts/PublicConfigContext'
import { apiFetch } from '@/lib/api/http'
import { clearSession, saveSession } from '@/lib/api/session'
import { ar } from '@/lib/i18n/ar'
import { applyDirection, RELOAD_GUARD_KEY } from '@/lib/i18n/direction'
import { en } from '@/lib/i18n/en'
import { APPLIED_LANGUAGE_STORAGE_KEY, LANGUAGE_STORAGE_KEY, setCurrentLanguage } from '@/lib/i18n/language'
import { rememberAppleSignIn } from '@/lib/storage/apple-link'
import { confirm } from '@/lib/ui/dialog'
import { isVersionLower } from '@/lib/utils/version'

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  canGoBack: jest.fn(() => true),
  dismissTo: jest.fn(),
}
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ id: 'l-1' }),
  Redirect: () => null,
}))

jest.mock('@/components/auth/WhatsAppOtpModal', () => ({ WhatsAppOtpModal: () => null }))
jest.mock('@/lib/push/push-notifications', () => ({
  registerPushToken: jest.fn().mockResolvedValue(null),
  unregisterPushToken: jest.fn().mockResolvedValue(undefined),
}))

const mockAuth: { value: unknown } = { value: null }
jest.mock('@/contexts/AuthContext', () => {
  const actual = jest.requireActual('@/contexts/AuthContext')
  return { ...actual, useAuth: () => mockAuth.value ?? actual.useAuth() }
})
const signedIn = { session: { accessToken: 'a' }, user: { id: 'u-1' }, loading: false, updateUser: jest.fn(), signOut: jest.fn() }

const originalFetch = global.fetch
const originalOS = Platform.OS

const reply = (status: number, body?: unknown) =>
  ({
    ok: status < 300,
    status,
    headers: new Headers(),
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  }) as unknown as Response
const ok = (data: unknown) => reply(200, { success: true, data })
const fail = (status: number, code: string) => reply(status, { success: false, error: { code, message: 'raw' } })

/** Routes `METHOD /path` to a reply; anything else answers an empty list. */
function serve(routes: Record<string, () => Response>) {
  const calls: Array<{ key: string; body?: unknown }> = []
  global.fetch = jest.fn().mockImplementation(async (url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${new URL(url).pathname}`
    calls.push({ key, body: init.body ? JSON.parse(init.body as string) : undefined })
    return routes[key]?.() ?? ok([])
  })
  return calls
}

const wrapper = ({ children }: { children: React.ReactNode }) => <I18nProvider initialLang="en">{children}</I18nProvider>

/** Answers the next native dialog by pressing the button with this label. */
const pressInAlert = (label: string) =>
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find((button) => button.text === label)?.onPress?.()
  })

beforeEach(async () => {
  jest.restoreAllMocks()
  jest.clearAllMocks()
  await clearSession()
  await AsyncStorage.clear()
  setCurrentLanguage('en')
  mockAuth.value = signedIn
  ;(AppleAuthentication.isAvailableAsync as jest.Mock).mockResolvedValue(false)
})

afterEach(() => {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => originalOS })
})

afterAll(() => {
  global.fetch = originalFetch
})

describe('layout direction', () => {
  const nativeRTL = (isRTL: boolean) => {
    Object.defineProperty(I18nManager, 'isRTL', { configurable: true, get: () => isRTL })
    jest.spyOn(I18nManager, 'forceRTL').mockImplementation(() => {})
    jest.spyOn(I18nManager, 'allowRTL').mockImplementation(() => {})
  }
  afterEach(() => nativeRTL(false))

  it('forces RTL for Arabic and reloads once, never looping', async () => {
    nativeRTL(false)

    await applyDirection('ar', { skip: false })
    await applyDirection('ar', { skip: false })

    expect(I18nManager.forceRTL).toHaveBeenCalledWith(true)
    expect(reloadAppAsync).toHaveBeenCalledTimes(1)
  })

  it('clears the guard once the direction matches, so switching back reloads again', async () => {
    await AsyncStorage.setItem(RELOAD_GUARD_KEY, 'ar')
    nativeRTL(true)

    await applyDirection('ar', { skip: false })
    expect(reloadAppAsync).not.toHaveBeenCalled()
    await expect(AsyncStorage.getItem(RELOAD_GUARD_KEY)).resolves.toBeNull()

    await applyDirection('en', { skip: false })
    expect(I18nManager.forceRTL).toHaveBeenLastCalledWith(false)
    expect(reloadAppAsync).toHaveBeenCalledTimes(1)
  })

  it('does nothing on web or in tests', async () => {
    nativeRTL(false)
    await applyDirection('ar')
    expect(I18nManager.forceRTL).not.toHaveBeenCalled()
    expect(reloadAppAsync).not.toHaveBeenCalled()
  })

  function Probe() {
    const { lang, choice, adoptLang } = useI18n()
    return (
      <TouchableOpacity testID="adopt" onPress={() => adoptLang('en')}>
        <Text testID="lang">{`${lang}:${choice ?? 'none'}`}</Text>
      </TouchableOpacity>
    )
  }

  it('boots the applied language over the pick', async () => {
    await AsyncStorage.setItem(APPLIED_LANGUAGE_STORAGE_KEY, 'en')
    await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, 'ar')

    const view = await render(<I18nProvider><Probe /></I18nProvider>)

    await waitFor(() => expect(view.getByTestId('lang').props.children).toBe('en:ar'))
  })

  it('remembers an adopted account language so a reload does not revert it', async () => {
    const view = await render(<I18nProvider><Probe /></I18nProvider>)
    await waitFor(() => expect(view.getByTestId('lang').props.children).toBe('ar:none'))

    await fireEvent.press(view.getByTestId('adopt'))

    await waitFor(async () => expect(await AsyncStorage.getItem(APPLIED_LANGUAGE_STORAGE_KEY)).toBe('en'))
    await expect(AsyncStorage.getItem(LANGUAGE_STORAGE_KEY)).resolves.toBeNull()
  })
})

describe('forced update', () => {
  it.each([
    ['1.0.0', '1.0.1', true],
    ['1.9.0', '1.10.0', true],
    ['1.0.0', '2', true],
    ['1.0.0', '1', false],
    ['1.0.0', '1.0.0', false],
    ['2.0.0', '1.9.9', false],
    ['1.0.0', '', false],
    ['1.0.0', null, false],
    ['1.0.0', 'v2', false],
    ['1.0.0', '1.0.0.1', false],
    [undefined, '2.0.0', false],
  ])('%s below %s: %s', (current, minimum, lower) => {
    expect(isVersionLower(current, minimum)).toBe(lower)
  })

  const gate = (value: Record<string, string>) =>
    render(
      <PublicConfigProvider initialValue={value}>
        <ForceUpdateGate>
          <Text>app</Text>
        </ForceUpdateGate>
      </PublicConfigProvider>,
      { wrapper },
    )

  it('blocks an old build and opens the store', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
    const view = await gate({ minVersionIos: '1.1', storeUrlIos: 'https://apps.apple.com/app/id1' })

    await fireEvent.press(view.getByTestId('force-update-button'))

    expect(openURL).toHaveBeenCalledWith('https://apps.apple.com/app/id1')
  })

  it('hides the button without a store URL', async () => {
    const view = await gate({ minVersionIos: '9' })
    expect(view.getByTestId('force-update')).toBeTruthy()
    expect(view.queryByTestId('force-update-button')).toBeNull()
  })

  it('stays open for the other platform, an unset value and a failed fetch', async () => {
    expect((await gate({ minVersionAndroid: '9' })).queryByTestId('force-update')).toBeNull()

    global.fetch = jest.fn().mockRejectedValue(new Error('offline'))
    const view = await render(
      <PublicConfigProvider>
        <ForceUpdateGate>
          <Text>app</Text>
        </ForceUpdateGate>
      </PublicConfigProvider>,
      { wrapper },
    )
    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    expect(view.queryByTestId('force-update')).toBeNull()
  })
})

describe('network errors', () => {
  it.each([
    ['ar', ar],
    ['en', en],
  ] as const)('are written in the app language (%s)', async (lang, dict) => {
    setCurrentLanguage(lang)
    global.fetch = jest.fn().mockRejectedValue(new TypeError('Network request failed'))

    const res = await apiFetch('/api/listings', { auth: false })

    expect(res.success ? null : res.error.message).toBe(dict['auth.err.network'])
  })
})

describe('server-ended session', () => {
  it('signs the UI out when the refresh is refused with 401', async () => {
    mockAuth.value = null
    await saveSession({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 600_000, user: { id: 'u-9' } } as never)
    global.fetch = jest.fn().mockResolvedValue(fail(401, 'INVALID_REFRESH_TOKEN'))
    function Who() {
      return <Text testID="who">{useAuth().user?.id ?? 'guest'}</Text>
    }
    const view = await render(
      <AuthProvider>
        <Who />
      </AuthProvider>,
    )
    await waitFor(() => expect(view.getByTestId('who').props.children).toBe('u-9'))

    await act(() => apiFetch('/api/listings/mine'))

    await waitFor(() => expect(view.getByTestId('who').props.children).toBe('guest'))
  })
})

describe('confirm dialog', () => {
  const ask = () => confirm({ title: 'Sure?', confirmLabel: 'Yes', cancelLabel: 'No' })

  it.each([
    ['Yes', true],
    ['No', false],
  ])('uses the native alert: %s', async (label, result) => {
    pressInAlert(label)
    await expect(ask()).resolves.toBe(result)
  })

  it.each([
    ['dialog-confirm', true],
    ['dialog-cancel', false],
  ])('draws its own modal on web: %s', async (testID, result) => {
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'web' })
    const view = await render(<DialogHost />, { wrapper })
    let answer!: Promise<boolean>
    await act(async () => {
      answer = ask()
    })

    await waitFor(() => expect(view.getByTestId('dialog')).toBeTruthy())
    await fireEvent.press(view.getByTestId(testID))

    await expect(answer).resolves.toBe(result)
    expect(view.queryByTestId('dialog')).toBeNull()
  })

  it('never confirms when nothing can show it', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'web' })
    await expect(ask()).resolves.toBe(false)
  })
})

describe('my listings confirmations', () => {
  const listing = { id: 'm-1', title: 'Sofa', priceEgp: 100, condition: 'UsedGood', status: 'Approved', expiresAt: null }

  it.each([
    ['mark-sold-m-1', en['common.confirm'], /m-1\/(mark-)?sold/],
    ['delete-listing-m-1', en['common.delete'], /DELETE .*m-1/],
  ])('%s acts only after confirming', async (testID, label, expected) => {
    const calls = serve({ 'GET /api/listings/mine': () => ok({ items: [listing], page: 1, pageSize: 50 }) })
    const view = await render(<MyListingsScreen />, { wrapper })
    await waitFor(() => view.getByTestId(testID))

    const alert = pressInAlert(en['common.cancel'])
    await fireEvent.press(view.getByTestId(testID))
    expect(calls.some((c) => expected.test(c.key))).toBe(false)

    alert.mockRestore()
    pressInAlert(label)
    await fireEvent.press(view.getByTestId(testID))
    await waitFor(() => expect(calls.some((c) => expected.test(c.key))).toBe(true))
  })
})

const detail = {
  id: 'l-1',
  title: 'Fridge',
  description: 'Clean',
  priceEgp: 1,
  condition: 'UsedGood',
  photos: [],
  attributesJson: '{}',
  categoryId: 'c',
  seller: { id: 's-1', displayName: 'Ali', accountType: 'Individual', memberSince: '2025-01-01T00:00:00Z' },
  viewCount: 0,
  isFavorite: false,
  isOwner: false,
  isSellerBlocked: false,
}

describe('block a seller', () => {
  const open = async (overrides: Record<string, unknown>, routes: Record<string, () => Response> = {}) => {
    const calls = serve({ 'GET /api/listings/l-1': () => ok({ ...detail, ...overrides }), ...routes })
    const view = await render(<ListingDetailScreen />, { wrapper })
    await waitFor(() => view.getByTestId('detail-share'))
    return { view, calls }
  }

  it('blocks after confirming, then hides the contact actions', async () => {
    const { view, calls } = await open({})
    pressInAlert(en['block.action'])

    await fireEvent.press(view.getByTestId('detail-block'))

    await waitFor(() => view.getByTestId('detail-blocked-banner'))
    expect(calls).toContainEqual({ key: 'POST /api/blocks', body: { userId: 's-1' } })
    expect(view.queryByTestId('detail-call')).toBeNull()
    expect(view.queryByTestId('detail-block')).toBeNull()
  })

  it('offers reporting instead, and cancel blocks nobody', async () => {
    const { view, calls } = await open({})
    const alert = pressInAlert(en['common.cancel'])

    await fireEvent.press(view.getByTestId('detail-block'))

    expect(alert.mock.calls[0][2]?.map((b) => b.text)).toEqual([
      en['common.cancel'],
      en['listings.report.title'],
      en['block.action'],
    ])
    expect(calls.some((c) => c.key === 'POST /api/blocks')).toBe(false)
  })

  it('unblocks from the banner and brings contact back', async () => {
    const { view, calls } = await open({ isSellerBlocked: true })
    expect(view.queryByTestId('detail-whatsapp')).toBeNull()
    pressInAlert(en['block.unblock'])

    await fireEvent.press(view.getByTestId('detail-unblock'))

    await waitFor(() => view.getByTestId('detail-whatsapp'))
    expect(calls.map((c) => c.key)).toContain('DELETE /api/blocks/s-1')
  })

  it('shows a refusal and stays unblocked', async () => {
    const { view } = await open({}, { 'POST /api/blocks': () => fail(409, 'CANNOT_BLOCK_ADMIN') })
    pressInAlert(en['block.action'])

    await fireEvent.press(view.getByTestId('detail-block'))

    await waitFor(() =>
      expect(view.getByTestId('detail-block-error').props.children).toBe(en['block.err.admin']),
    )
    expect(view.getByTestId('detail-call')).toBeTruthy()
  })

  it('tells a blocked buyer only that contact is unavailable', async () => {
    const { view } = await open({}, { 'POST /api/listings/l-1/contact-reveal': () => fail(403, 'USER_BLOCKED') })

    await fireEvent.press(view.getByTestId('detail-call'))

    await waitFor(() =>
      expect(view.getByTestId('detail-contact-error').props.children).toBe(en['detail.errContactUnavailable']),
    )
  })

  it('lists blocked users and removes one after unblocking', async () => {
    let blocked = [{ userId: 's-1', displayName: 'Ali', avatarUrl: null, blockedAt: '2026-01-01T00:00:00Z' }]
    serve({
      'GET /api/blocks': () => ok({ items: blocked, page: 1, pageSize: 20, totalCount: blocked.length }),
      'DELETE /api/blocks/s-1': () => {
        blocked = []
        return reply(204)
      },
    })
    const view = await render(<BlockedUsersScreen />, { wrapper })
    await waitFor(() => view.getByTestId('unblock-s-1'))
    pressInAlert(en['block.unblock'])

    await fireEvent.press(view.getByTestId('unblock-s-1'))

    await waitFor(() => view.getByTestId('blocked-empty'))
  })
})

describe('edit profile', () => {
  const me = {
    id: 'u-1',
    fullName: 'Mona Ali',
    email: 'mona@jadded.eg',
    phoneNumber: '+201012345678',
    isPhoneVerified: true,
    accountType: 'Merchant',
    showroomName: 'Mona Store',
  }

  const open = async (profile: Record<string, unknown>, put: () => Response = () => ok({ id: 'u-1' })) => {
    const calls = serve({ 'GET /api/auth/me': () => ok({ ...me, ...profile }), 'PUT /api/auth/profile': put })
    const view = await render(<EditProfileScreen />, { wrapper })
    await waitFor(() => view.getByTestId('edit-name'))
    return { view, calls }
  }

  it('prefills and keeps a merchant a merchant', async () => {
    const { view, calls } = await open({})

    expect(view.getByTestId('edit-phone').props.value).toBe('+201012345678')
    expect(view.queryByTestId('edit-become-merchant')).toBeNull()
    await fireEvent.press(view.getByTestId('edit-save'))

    await waitFor(() => view.getByTestId('edit-saved'))
    expect(calls.find((c) => c.key === 'PUT /api/auth/profile')?.body).toEqual({
      fullName: 'Mona Ali',
      phoneNumber: '+201012345678',
      accountType: 'Merchant',
      showroomName: 'Mona Store',
    })
  })

  it('warns only when the number really changes', async () => {
    const { view } = await open({})

    await fireEvent.changeText(view.getByTestId('edit-phone'), '01012345678')
    expect(view.queryByTestId('edit-phone-warning')).toBeNull()
    await fireEvent.changeText(view.getByTestId('edit-phone'), '01112345678')
    expect(view.getByTestId('edit-phone-warning')).toBeTruthy()
  })

  it('lists the warnings before an individual becomes a merchant', async () => {
    const { view } = await open({ accountType: 'Individual', showroomName: null })

    await fireEvent.press(view.getByTestId('edit-become-merchant'))

    expect(view.getByText(en['auth.merchantConfirm.permanent'])).toBeTruthy()
    await fireEvent.press(view.getByTestId('edit-merchant-cancel'))
    expect(view.queryByTestId('edit-showroom')).toBeNull()
  })

  it('marks a number that belongs to someone else', async () => {
    const { view } = await open({}, () => fail(409, 'PHONE_ALREADY_IN_USE'))

    await fireEvent.press(view.getByTestId('edit-save'))

    await waitFor(() => view.getByText(en['auth.err.phoneInUse']))
  })
})

describe('deleting an Apple account', () => {
  beforeEach(async () => {
    ;(AppleAuthentication.isAvailableAsync as jest.Mock).mockResolvedValue(true)
    ;(AppleAuthentication.signInAsync as jest.Mock).mockResolvedValue({ identityToken: 'tok', authorizationCode: 'code' })
    await rememberAppleSignIn('u-1')
  })

  const open = async () => {
    const view = await render(
      <DeleteAccountCard userId="u-1" hasPassword onDeleted={jest.fn()} onSetPassword={jest.fn()} />,
      { wrapper },
    )
    await fireEvent.press(view.getByTestId('delete-account-button'))
    await waitFor(() => view.getByTestId('delete-confirm-apple-button'))
    return view
  }

  it('proves with Apple and sends the authorization code', async () => {
    const calls = serve({})
    const view = await open()
    expect(view.queryByTestId('delete-password-input')).toBeNull()

    await fireEvent.press(view.getByTestId('delete-confirm-apple-button'))

    await waitFor(() =>
      expect(calls).toContainEqual({
        key: 'DELETE /api/auth/me',
        body: { provider: 'apple', idToken: 'tok', appleAuthorizationCode: 'code' },
      }),
    )
  })

  it('falls back to the password when Apple is refused', async () => {
    serve({ 'DELETE /api/auth/me': () => fail(403, 'REAUTH_FAILED') })
    const view = await open()

    await fireEvent.press(view.getByTestId('delete-confirm-apple-button'))

    await waitFor(() => view.getByTestId('delete-password-input'))
  })
})

describe('store configuration', () => {
  const original = process.env
  afterEach(() => {
    process.env = original
  })

  const load = (webUrl: string) => {
    process.env = { ...original, EXPO_PUBLIC_WEB_URL: webUrl }
    let expo: Record<string, any> = {}
    jest.isolateModules(() => {
      expo = require('../app.config').expo
    })
    return expo
  }

  it('claims listing links only for a public https web origin', () => {
    const expo = load('https://jadded.example.com')
    expect(expo.ios.associatedDomains).toEqual(['applinks:jadded.example.com'])
    expect(expo.android.intentFilters[0]).toMatchObject({
      autoVerify: true,
      data: [{ scheme: 'https', host: 'jadded.example.com', pathPrefix: '/listings/' }],
    })
  })

  it.each(['', 'http://jadded.example.com', 'https://localhost:3000', 'https://192.168.1.5', 'https://a.example.com:8443'])(
    'claims none for %p',
    (url) => {
      const expo = load(url)
      expect(expo.ios.associatedDomains).toBeUndefined()
      expect(expo.android.intentFilters).toBeUndefined()
    },
  )

  it('declares the store settings', () => {
    const expo = load('')
    expect(expo.ios.supportsTablet).toBe(false)
    expect(expo.ios.config.usesNonExemptEncryption).toBe(false)
    // Videos are recorded with sound (R71).
    expect(expo.android.blockedPermissions).not.toContain('android.permission.RECORD_AUDIO')
    expect(expo.plugins).toEqual(expect.arrayContaining(['expo-video', 'react-native-compressor']))
    const enStrings = require('../locales/en.json')
    expect(Object.keys(require('../locales/ar.json'))).toEqual(Object.keys(enStrings))
  })

  it('submits Android as an internal draft without invented credentials', () => {
    expect(require('../eas.json').submit.production).toEqual({
      android: { track: 'internal', releaseStatus: 'draft' },
      ios: {},
    })
  })
})
