import { useCallback } from 'react'
import { useRouter, type Href } from 'expo-router'
import { ApiRequestError } from '@/lib/api/http'

const AUTH_REQUIRED_CODES = new Set(['CONTACT_AUTH_REQUIRED', 'UNAUTHORIZED', 'HTTP_401'])

/** True when the API refused the call because nobody is signed in (or the session died). */
export function isAuthRequiredError(err: unknown): boolean {
  return err instanceof ApiRequestError && AUTH_REQUIRED_CODES.has(err.code)
}

/** Sends a guest to the login screen and remembers the in-app path to come back to. */
export function useLoginRedirect() {
  const router = useRouter()
  return useCallback(
    (returnTo: string) => {
      router.push({ pathname: '/(auth)/login', params: { returnTo } } as Href)
    },
    [router],
  )
}
