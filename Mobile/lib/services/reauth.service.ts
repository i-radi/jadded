import * as AppleAuthentication from 'expo-apple-authentication'
import { GoogleSignin, isErrorWithCode, statusCodes } from '@react-native-google-signin/google-signin'
import type { DeleteAccountProof } from '@/lib/services/auth.service'

/** Fresh provider tokens for actions that need the user to prove who they are again. */

export type ReauthProvider = 'google' | 'apple'

/** `null` when the user closed the provider's sheet. Throws when no token could be obtained. */
export async function getFreshProof(provider: ReauthProvider): Promise<DeleteAccountProof | null> {
  if (provider === 'apple') return getFreshAppleProof()
  const idToken = await getFreshGoogleToken()
  return idToken ? { provider, idToken } : null
}

async function getFreshGoogleToken(): Promise<string | null> {
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() ?? ''
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim() ?? ''
  GoogleSignin.configure({ webClientId, ...(iosClientId ? { iosClientId } : {}) })
  try {
    await GoogleSignin.hasPlayServices()
    // Without this a cached token is returned, which the server rejects as too old.
    await GoogleSignin.signOut().catch(() => {})
    const response = await GoogleSignin.signIn()
    if (response.type === 'cancelled') return null
    if (!response.data?.idToken) throw new Error('No Google id token')
    return response.data.idToken
  } catch (err) {
    if (isErrorWithCode(err) && (err.code === statusCodes.SIGN_IN_CANCELLED || err.code === statusCodes.IN_PROGRESS)) {
      return null
    }
    throw err
  }
}

async function getFreshAppleProof(): Promise<DeleteAccountProof | null> {
  try {
    const credential = await AppleAuthentication.signInAsync({ requestedScopes: [] })
    if (!credential.identityToken) throw new Error('No Apple identity token')
    return {
      provider: 'apple',
      idToken: credential.identityToken,
      ...(credential.authorizationCode ? { appleAuthorizationCode: credential.authorizationCode } : {}),
    }
  } catch (err) {
    if (typeof err === 'object' && err !== null && (err as { code?: string }).code === 'ERR_REQUEST_CANCELED') {
      return null
    }
    throw err
  }
}
