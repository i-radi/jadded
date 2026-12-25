import AsyncStorage from '@react-native-async-storage/async-storage'

export type Language = 'en' | 'ar'

export const LANGUAGE_STORAGE_KEY = 'jadded.lang'

let currentLanguage: Language = 'ar'

/** The language on screen, for code outside React (the `Accept-Language` header). */
export function getCurrentLanguage(): Language {
  return currentLanguage
}

export function setCurrentLanguage(language: Language): void {
  currentLanguage = language
}

/** The language picked on this device, or `null` when none was picked (or storage fails). */
export async function loadLanguageChoice(): Promise<Language | null> {
  try {
    const stored = await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY)
    return stored === 'en' || stored === 'ar' ? stored : null
  } catch {
    return null
  }
}

export async function saveLanguageChoice(language: Language): Promise<void> {
  try {
    await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, language)
  } catch {
    // The choice still applies for this run.
  }
}

/** The language last shown, including one adopted from the account; restored first at boot. */
export const APPLIED_LANGUAGE_STORAGE_KEY = 'jadded.lang.applied'

export async function loadAppliedLanguage(): Promise<Language | null> {
  try {
    const stored = await AsyncStorage.getItem(APPLIED_LANGUAGE_STORAGE_KEY)
    return stored === 'en' || stored === 'ar' ? stored : null
  } catch {
    return null
  }
}

/** `false` when it could not be stored: a reload would then come back in the old language. */
export async function saveAppliedLanguage(language: Language): Promise<boolean> {
  try {
    await AsyncStorage.setItem(APPLIED_LANGUAGE_STORAGE_KEY, language)
    return true
  } catch {
    return false
  }
}
