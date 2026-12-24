import AsyncStorage from '@react-native-async-storage/async-storage'
import { reloadAppAsync } from 'expo'
import { I18nManager, Platform } from 'react-native'
import type { Language } from '@/lib/i18n/language'

/**
 * Keeps the native layout direction in step with the app language (Arabic RTL, English LTR),
 * whatever the phone is set to. React Native only applies a new direction after a reload.
 */

/** The language we already reloaded for; stops a reload loop where the direction cannot be forced. */
export const RELOAD_GUARD_KEY = 'jadded.lang.reloadFor'

/** Web has no native direction, and tests must never reload. */
function isUnsupported(): boolean {
  return Platform.OS === 'web' || process.env.NODE_ENV === 'test'
}

/** True when switching to `language` restarts the app. */
export function willRestartFor(language: Language): boolean {
  return !isUnsupported() && I18nManager.isRTL !== (language === 'ar')
}

/** An explicit pick by the user may try a reload again. */
export async function clearReloadGuard(): Promise<void> {
  try {
    await AsyncStorage.removeItem(RELOAD_GUARD_KEY)
  } catch {
    // Worst case the direction changes at the next cold start.
  }
}

export async function applyDirection(language: Language, { skip = isUnsupported() } = {}): Promise<void> {
  if (skip) return
  const rtl = language === 'ar'
  try {
    I18nManager.allowRTL(rtl)
    I18nManager.forceRTL(rtl)
    if (I18nManager.isRTL === rtl) {
      await AsyncStorage.removeItem(RELOAD_GUARD_KEY)
      return
    }
    if ((await AsyncStorage.getItem(RELOAD_GUARD_KEY)) === language) return
    await AsyncStorage.setItem(RELOAD_GUARD_KEY, language)
    await reloadAppAsync()
  } catch {
    // Without the stored guard a reload could loop, so stay as we are.
  }
}
