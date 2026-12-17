import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { clearSession, loadSession, saveSession, type AuthSession } from '@/lib/api/session'

interface AuthContextValue {
  session: AuthSession | null
  loading: boolean
  signIn: (session: AuthSession) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  loading: true,
  signIn: async () => {},
  signOut: async () => {},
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
    await clearSession()
    setSession(null)
  }, [])

  return (
    <AuthContext.Provider value={{ session, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext)
}
