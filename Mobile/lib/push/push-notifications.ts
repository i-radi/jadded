import AsyncStorage from '@react-native-async-storage/async-storage'
import Constants from 'expo-constants'
import * as Device from 'expo-device'
import { Platform } from 'react-native'
import { registerDevicePushToken, removeDevicePushToken, type PushPlatform } from '@/lib/services/devices.service'

/**
 * Push registration for subscription events (Sprint 7).
 *
 * Everything here is best-effort and must never throw or block sign-in / sign-out:
 * Expo Go, simulators, web, a denied permission, a build without push credentials and a
 * failing API call all end in a silent `null` / no-op.
 */

export const PUSH_TOKEN_STORAGE_KEY = 'jadded.pushToken'
export const SUBSCRIPTION_ROUTE = '/subscription'

type NotificationsModule = typeof import('expo-notifications')

/** Expo Go has no remote push since SDK 53, and merely loading the module there logs errors. */
function isExpoGo(): boolean {
  const constants = Constants as unknown as { executionEnvironment?: string; appOwnership?: string | null }
  return constants.executionEnvironment === 'storeClient' || constants.appOwnership === 'expo'
}

/** Loaded lazily so an unsupported runtime never evaluates the native module. */
export function loadNotifications(): NotificationsModule | null {
  if (Platform.OS === 'web' || isExpoGo()) return null
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-notifications') as NotificationsModule
  } catch {
    return null
  }
}

function resolveProjectId(): string | null {
  const constants = Constants as unknown as {
    expoConfig?: { extra?: { eas?: { projectId?: string } } } | null
    easConfig?: { projectId?: string } | null
  }
  return constants.expoConfig?.extra?.eas?.projectId ?? constants.easConfig?.projectId ?? null
}

function currentPlatform(): PushPlatform | null {
  return Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : null
}

/** Asks for permission if needed and returns the Expo push token, or `null` when unavailable. */
export async function getExpoPushToken(): Promise<string | null> {
  try {
    const platform = currentPlatform()
    if (!platform || !Device.isDevice) return null
    const projectId = resolveProjectId()
    if (!projectId) return null
    const Notifications = loadNotifications()
    if (!Notifications) return null

    if (platform === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.DEFAULT,
      })
    }

    let permission = await Notifications.getPermissionsAsync()
    if (!permission.granted && permission.canAskAgain !== false) {
      permission = await Notifications.requestPermissionsAsync()
    }
    if (!permission.granted) return null

    const token = await Notifications.getExpoPushTokenAsync({ projectId })
    return token?.data ? token.data : null
  } catch {
    return null
  }
}

/**
 * Call after sign-in (and on launch with a stored session). Registers this device with the
 * API and remembers the token so sign-out can remove it. Returns the token or `null`.
 */
export async function registerPushToken(): Promise<string | null> {
  try {
    const platform = currentPlatform()
    if (!platform) return null
    const token = await getExpoPushToken()
    if (!token) return null
    await registerDevicePushToken(token, platform)
    await AsyncStorage.setItem(PUSH_TOKEN_STORAGE_KEY, token)
    return token
  } catch {
    return null
  }
}

/** Call BEFORE the session is cleared on sign-out: the DELETE needs the access token. */
export async function unregisterPushToken(): Promise<void> {
  try {
    const token = await AsyncStorage.getItem(PUSH_TOKEN_STORAGE_KEY)
    if (!token) return
    await AsyncStorage.removeItem(PUSH_TOKEN_STORAGE_KEY)
    await removeDevicePushToken(token)
  } catch {
    // Best-effort: the API also drops tokens the push provider reports as invalid.
  }
}

/**
 * In-app route for a tapped notification: subscription events (`subscription_activated`,
 * `subscription_expiring`, `subscription_expired`) and `payment_proof_rejected` open the
 * My Subscription screen. Anything else is ignored.
 */
export function routeForNotificationData(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null
  const type = (data as { type?: unknown }).type
  if (typeof type !== 'string') return null
  if (type.startsWith('subscription_') || type === 'payment_proof_rejected') return SUBSCRIPTION_ROUTE
  return null
}
