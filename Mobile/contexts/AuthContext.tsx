import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import {
  clearSession,
  getSession,
  loadSession,
  saveSession,
  subscribeSessionExpired,
  type AuthSession,
  type AuthUser,
} from '@/lib/api/session'
import { setErrorReportingUser } from '@/lib/observability/sentry'
import { registerPushToken, unregisterPushToken } from '@/lib/push/push-notifications'
import { logout } from '@/lib/services/auth.service'

interface AuthContextValue {
  session: AuthSession | null
  user: AuthUser | null
  loading: boolean
  signIn: (session: AuthSession) => Promise<void>
  signOut: () => Promise<void>
  updateUser: (user: AuthUser) => Promise<void>
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  user: null,
  loading: true,
  signIn: async () => {},
  signOut: async () => {},
  updateUser: async () => {},
})

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null)
  const [loading, setLoading] = useState(true)

  // A refused refresh ends the session in the UI too, not only in storage.
  useEffect(() => subscribeSessionExpired(() => setSession(null)), [])

  useEffect(() => {
    void loadSession().then((s) => {
      setSession(s)
      setLoading(false)
      // Refreshes the device registration for a returning signed-in user (silent no-op otherwise).
      if (s) void registerPushToken()
    })
  }, [])

  const userId = session?.user?.id ?? null
  useEffect(() => setErrorReportingUser(userId), [userId])

  const signIn = useCallback(async (next: AuthSession) => {
    await saveSession(next)
    setSession(next)
    // Best-effort and never awaited: asks for notification permission, then registers the device.
    void registerPushToken()
  }, [])

  const signOut = useCallback(async () => {
    // Must run while the access token is still valid; it never throws.
    await unregisterPushToken()
    // The stored token, not the one in state: the HTTP client rotates it without telling us.
    const refreshToken = getSession()?.refreshToken ?? session?.refreshToken
    if (refreshToken) {
      await logout(refreshToken).catch(() => {})
    }
    await clearSession()
    setSession(null)
  }, [session?.refreshToken])

  const updateUser = useCallback(
    async (user: AuthUser) => {
      if (!session) return
      // Built on the stored session: writing back a rotated refresh token would sign the user out everywhere.
      const next: AuthSession = { ...(getSession() ?? session), user }
      await saveSession(next)
      setSession(next)
    },
    [session],
  )

  return (
    <AuthContext.Provider value={{ session, user: session?.user ?? null, loading, signIn, signOut, updateUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext)
}
