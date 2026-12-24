import AsyncStorage from '@react-native-async-storage/async-storage'
import Constants from 'expo-constants'
import * as Notifications from 'expo-notifications'
import { Alert, Platform } from 'react-native'
import {
  ensureNotificationChannels,
  PUSH_TOKEN_STORAGE_KEY,
  registerPushToken,
  routeForNotificationData,
  unregisterPushToken,
} from '@/lib/push/push-notifications'
import { ar } from '@/lib/i18n/ar'
import { en } from '@/lib/i18n/en'
import { setCurrentLanguage } from '@/lib/i18n/language'
import { subscriptionErrorKey } from '@/lib/utils/subscription-errors'

const mockRegister = jest.fn()
const mockRemove = jest.fn()
jest.mock('@/lib/services/devices.service', () => ({
  registerDevicePushToken: (...args: unknown[]) => mockRegister(...args),
  removeDevicePushToken: (...args: unknown[]) => mockRemove(...args),
}))

const device = jest.requireMock('expo-device') as { isDevice: boolean }
const constants = Constants as unknown as {
  expoConfig: { extra: Record<string, unknown> }
  executionEnvironment?: string
}
const notifications = Notifications as jest.Mocked<typeof Notifications>

function setPlatform(os: string) {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os })
}

describe('push-notifications', () => {
  const originalOS = Platform.OS

  beforeEach(async () => {
    jest.clearAllMocks()
    await AsyncStorage.clear()
    setPlatform('android')
    device.isDevice = true
    constants.expoConfig.extra = { eas: { projectId: 'project-1' } }
    constants.executionEnvironment = undefined
    mockRegister.mockResolvedValue(undefined)
    mockRemove.mockResolvedValue(undefined)
    notifications.getPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true } as never)
    notifications.requestPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true } as never)
    notifications.getExpoPushTokenAsync.mockResolvedValue({ type: 'expo', data: 'ExponentPushToken[abc]' } as never)
  })

  afterAll(() => {
    setPlatform(originalOS)
    device.isDevice = false
    constants.expoConfig.extra = {}
  })

  it('registers the Expo token with the API and remembers it', async () => {
    await expect(registerPushToken()).resolves.toBe('ExponentPushToken[abc]')

    expect(notifications.getExpoPushTokenAsync).toHaveBeenCalledWith({ projectId: 'project-1' })
    expect(mockRegister).toHaveBeenCalledWith('ExponentPushToken[abc]', 'android')
    await expect(AsyncStorage.getItem(PUSH_TOKEN_STORAGE_KEY)).resolves.toBe('ExponentPushToken[abc]')
  })

  it('asks for permission when it was not granted yet', async () => {
    notifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true } as never)

    await expect(registerPushToken()).resolves.toBe('ExponentPushToken[abc]')
    expect(notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1)
  })

  it('stays silent when permission is denied', async () => {
    notifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true } as never)
    notifications.requestPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false } as never)

    await expect(registerPushToken()).resolves.toBeNull()
    expect(notifications.getExpoPushTokenAsync).not.toHaveBeenCalled()
    expect(mockRegister).not.toHaveBeenCalled()
  })

  it('stays silent on a simulator', async () => {
    device.isDevice = false

    await expect(registerPushToken()).resolves.toBeNull()
    expect(notifications.getPermissionsAsync).not.toHaveBeenCalled()
  })

  it('stays silent in Expo Go', async () => {
    constants.executionEnvironment = 'storeClient'

    await expect(registerPushToken()).resolves.toBeNull()
    expect(notifications.getPermissionsAsync).not.toHaveBeenCalled()
  })

  it('stays silent on web and without an EAS project id', async () => {
    setPlatform('web')
    await expect(registerPushToken()).resolves.toBeNull()

    setPlatform('ios')
    constants.expoConfig.extra = {}
    await expect(registerPushToken()).resolves.toBeNull()
    expect(mockRegister).not.toHaveBeenCalled()
  })

  it('swallows token and API failures', async () => {
    notifications.getExpoPushTokenAsync.mockRejectedValue(new Error('no FCM credentials'))
    await expect(registerPushToken()).resolves.toBeNull()

    notifications.getExpoPushTokenAsync.mockResolvedValue({ type: 'expo', data: 'ExponentPushToken[abc]' } as never)
    mockRegister.mockRejectedValue(new Error('offline'))
    await expect(registerPushToken()).resolves.toBeNull()
    await expect(AsyncStorage.getItem(PUSH_TOKEN_STORAGE_KEY)).resolves.toBeNull()
  })

  it('unregisterPushToken deletes the remembered token and forgets it', async () => {
    await AsyncStorage.setItem(PUSH_TOKEN_STORAGE_KEY, 'ExponentPushToken[abc]')

    await unregisterPushToken()

    expect(mockRemove).toHaveBeenCalledWith('ExponentPushToken[abc]')
    await expect(AsyncStorage.getItem(PUSH_TOKEN_STORAGE_KEY)).resolves.toBeNull()
  })

  it('unregisterPushToken is a no-op without a token and never throws', async () => {
    await expect(unregisterPushToken()).resolves.toBeUndefined()
    expect(mockRemove).not.toHaveBeenCalled()

    await AsyncStorage.setItem(PUSH_TOKEN_STORAGE_KEY, 'ExponentPushToken[abc]')
    mockRemove.mockRejectedValue(new Error('401'))
    await expect(unregisterPushToken()).resolves.toBeUndefined()
  })

  it('routes every listing event to My Listings', () => {
    for (const event of ['approved', 'needs_revision', 'rejected', 'suspended', 'expiring', 'expired', 'takedown', 'restored']) {
      expect(routeForNotificationData({ type: 'listing', event, listingId: 'l-1' })).toBe('/listings/mine')
    }
  })

  it('names the channels a push without channelId can land on, in the current language', async () => {
    setCurrentLanguage('en')
    await ensureNotificationChannels()
    setCurrentLanguage('ar')
    await ensureNotificationChannels()

    expect(notifications.setNotificationChannelAsync.mock.calls).toEqual([
      ['default', { name: en['push.channelName'], importance: 3 }],
      ['expo_notifications_fallback_notification_channel', { name: en['push.channelName'], importance: 4 }],
      ['default', { name: ar['push.channelName'], importance: 3 }],
      ['expo_notifications_fallback_notification_channel', { name: ar['push.channelName'], importance: 4 }],
    ])
  })

  it('creates no channel outside Android and never throws', async () => {
    notifications.setNotificationChannelAsync.mockRejectedValueOnce(new Error('unavailable'))
    await expect(ensureNotificationChannels()).resolves.toBeUndefined()

    notifications.setNotificationChannelAsync.mockClear()
    setPlatform('ios')
    await ensureNotificationChannels()
    expect(notifications.setNotificationChannelAsync).not.toHaveBeenCalled()
  })

  it('routes subscription notifications to the subscription screen', () => {
    for (const type of ['subscription_activated', 'subscription_expiring', 'subscription_expired', 'payment_proof_rejected']) {
      expect(routeForNotificationData({ type, subscriptionId: 's-1' })).toBe('/subscription')
    }
    expect(routeForNotificationData({ type: 'listing_approved' })).toBeNull()
    expect(routeForNotificationData({ type: 42 })).toBeNull()
    expect(routeForNotificationData(null)).toBeNull()
    expect(routeForNotificationData(undefined)).toBeNull()
  })
})

describe('subscription error messages', () => {
  const codes = [
    'PHONE_VERIFICATION_REQUIRED',
    'PHONE_ALREADY_VERIFIED',
    'WHATSAPP_OTP_UNAVAILABLE',
    'PLAN_NOT_FOUND',
    'PLAN_NOT_PURCHASABLE',
    'PAYMENT_PROVIDER_UNAVAILABLE',
    'PAYMENT_PROOF_REQUIRED',
    'DUPLICATE_PAYMENT_REFERENCE',
    'PAYMENT_PROOF_ALREADY_PENDING',
    'MANUAL_PAYMENT_UNAVAILABLE',
    'SUBSCRIPTION_NOT_FOUND',
    'LISTING_NOT_BOOSTABLE',
    'LISTING_ALREADY_BOOSTED',
    'BOOST_NOT_AVAILABLE',
    'PAYMENT_FAILED',
    'OTP_INVALID_OR_EXPIRED',
    'OTP_RATE_LIMITED',
    'PROFILE_PHONE_REQUIRED',
  ]

  it.each(codes)('%s has a localised message in EN and AR', (code) => {
    const key = subscriptionErrorKey(code)
    expect(key).not.toBeNull()
    expect(en[key!].length).toBeGreaterThan(0)
    expect(ar[key!].length).toBeGreaterThan(0)
  })

  it('returns null for an unknown code', () => {
    expect(subscriptionErrorKey('SOMETHING_ELSE')).toBeNull()
    expect(subscriptionErrorKey(null)).toBeNull()
  })
})

describe('notification explanation', () => {
  const originalOS = Platform.OS

  beforeEach(async () => {
    jest.clearAllMocks()
    await AsyncStorage.clear()
    setCurrentLanguage('en')
    setPlatform('android')
    device.isDevice = true
    constants.expoConfig.extra = { eas: { projectId: 'project-1' } }
    notifications.requestPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false } as never)
  })

  afterAll(() => {
    setPlatform(originalOS)
    device.isDevice = false
    constants.expoConfig.extra = {}
  })

  it('explains once, before the system prompt, when not yet decided', async () => {
    notifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true, status: 'undetermined' } as never)
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled()
      buttons?.[0]?.onPress?.()
    })

    await registerPushToken()

    expect(alert).toHaveBeenCalledWith(en['push.explainTitle'], en['push.explainBody'], expect.any(Array), expect.anything())
    expect(alert.mock.calls[0][2]).toHaveLength(1)
    expect(notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1)
    alert.mockRestore()
  })

  it('stays quiet once the user has decided', async () => {
    notifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true, status: 'denied' } as never)
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})

    await registerPushToken()

    expect(alert).not.toHaveBeenCalled()
    alert.mockRestore()
  })
})
