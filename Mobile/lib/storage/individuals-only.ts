import AsyncStorage from '@react-native-async-storage/async-storage'

export const INDIVIDUALS_ONLY_KEY = 'jadded.feed.individualsOnly'

/** `null` = the user never chose, so the server default applies. */
export async function loadIndividualsOnlyChoice(): Promise<boolean | null> {
  try {
    const raw = await AsyncStorage.getItem(INDIVIDUALS_ONLY_KEY)
    if (raw === 'true') return true
    return raw === 'false' ? false : null
  } catch {
    return null
  }
}

export async function saveIndividualsOnlyChoice(value: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(INDIVIDUALS_ONLY_KEY, String(value))
  } catch {
    // Ignore storage write errors so browsing is never blocked.
  }
}
