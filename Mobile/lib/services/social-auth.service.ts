import { callApi } from '@/lib/api/http'
import type { AuthSession } from '@/lib/api/session'

export interface SocialAuthResponse extends AuthSession {
  requiresProfileCompletion: boolean
  isNewUser: boolean
}

export async function loginWithGoogle(idToken: string): Promise<SocialAuthResponse> {
  return callApi<SocialAuthResponse>('/api/auth/oauth/google', {
    method: 'POST',
    auth: false,
    body: { idToken },
  })
}

export async function loginWithApple(idToken: string, fullName?: string | null): Promise<SocialAuthResponse> {
  return callApi<SocialAuthResponse>('/api/auth/oauth/apple', {
    method: 'POST',
    auth: false,
    body: {
      idToken,
      ...(fullName ? { fullName } : {}),
    },
  })
}
