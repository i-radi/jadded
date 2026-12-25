import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'
import type { Language } from '@/lib/i18n/language'

export interface AuthUser {
  id: string
  email: string
  role?: string
  fullName?: string
  roles?: string[]
  isEmailVerified: boolean
  requiresProfileCompletion: boolean
  /** `false` for social-only accounts. Missing on sessions stored before this field existed. */
  hasPassword?: boolean
  /** Absolute URL, or a relative `/api/auth/avatars/...` path. */
  avatarUrl?: string | null
  /** Language of the messages the server sends this user. */
  preferredLanguage?: Language
  /** `true` until the current Terms and Privacy Policy are accepted. */
  requiresTermsAcceptance?: boolean
}

export interface AuthSession {
  accessToken: string
  refreshToken: string
  expiresAt: number
  user?: AuthUser
}

const SESSION_KEY = 'jadded.session'
let cachedSession: AuthSession | null | undefined

export function getSession(): AuthSession | null {
  return cachedSession ?? null
}

export async function loadSession(): Promise<AuthSession | null> {
  if (cachedSession !== undefined) return cachedSession
  try {
    const raw = Platform.OS === 'web'
      ? await AsyncStorage.getItem(SESSION_KEY)
      : await SecureStore.getItemAsync(SESSION_KEY)
    cachedSession = raw ? (JSON.parse(raw) as AuthSession) : null
  } catch {
    cachedSession = null
  }
  return cachedSession
}

export async function saveSession(session: AuthSession): Promise<void> {
  cachedSession = session
  const raw = JSON.stringify(session)
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(SESSION_KEY, raw)
  } else {
    await SecureStore.setItemAsync(SESSION_KEY, raw)
  }
}

type ExpiryListener = () => void
const expiryListeners = new Set<ExpiryListener>()

/** Told when the server ends the session (not on an ordinary sign-out). */
export function subscribeSessionExpired(listener: ExpiryListener): () => void {
  expiryListeners.add(listener)
  return () => {
    expiryListeners.delete(listener)
  }
}

export async function expireSession(): Promise<void> {
  await clearSession()
  for (const listener of [...expiryListeners]) listener()
}

export async function clearSession(): Promise<void> {
  cachedSession = null
  if (Platform.OS === 'web') {
    await AsyncStorage.removeItem(SESSION_KEY)
  } else {
    await SecureStore.deleteItemAsync(SESSION_KEY)
  }
}
