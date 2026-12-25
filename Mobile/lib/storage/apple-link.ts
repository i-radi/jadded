import AsyncStorage from '@react-native-async-storage/async-storage'

/**
 * The API does not say which providers an account uses, so this device remembers who signed
 * in with Apple: deleting such an account must hand Apple's code to the server for revocation.
 */
const key = (userId: string) => `jadded.appleLinked.${userId}`

export async function rememberAppleSignIn(userId: string): Promise<void> {
  try {
    await AsyncStorage.setItem(key(userId), '1')
  } catch {
    // Only the hint is lost.
  }
}

export async function hasSignedInWithApple(userId: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(key(userId))) === '1'
  } catch {
    return false
  }
}
