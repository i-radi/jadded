import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { clearSession, loadSession, saveSession, type AuthSession, type AuthUser } from '@/lib/api/session'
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

  useEffect(() => {
    void loadSession().then((s) => {
      setSession(s)
      setLoading(false)
    })
  }, [])

  const signIn = useCallback(async (next: AuthSession) => {
    await saveSession(next)
    setSession(next)
  }, [])

  const signOut = useCallback(async () => {
    const refreshToken = session?.refreshToken
    if (refreshToken) {
      await logout(refreshToken).catch(() => {})
    }
    await clearSession()
    setSession(null)
  }, [session?.refreshToken])

  const updateUser = useCallback(
    async (user: AuthUser) => {
      if (!session) return
      const next: AuthSession = { ...session, user }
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
