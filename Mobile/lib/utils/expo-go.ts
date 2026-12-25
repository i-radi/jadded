import Constants from 'expo-constants'

/** Expo Go ships without this app's native modules (push, error reporting). */
export function isExpoGo(): boolean {
  const constants = Constants as unknown as { executionEnvironment?: string; appOwnership?: string | null }
  return constants.executionEnvironment === 'storeClient' || constants.appOwnership === 'expo'
}
