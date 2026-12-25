import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { getPublicConfig } from '@/lib/services/config.service'

export interface PublicConfigState {
  /** `false` while loading or until a request succeeds; a failed refresh keeps the last value. */
  paidPlansEnabled: boolean
  individualsOnlyDefault: boolean
  /** Oldest version still allowed per platform, and where to update; absent when not set. */
  minVersionIos?: string | null
  minVersionAndroid?: string | null
  storeUrlIos?: string | null
  storeUrlAndroid?: string | null
  /** Version of the Terms and Privacy Policy in force; absent until loaded. */
  termsVersion?: string | null
  videoMaxSeconds?: number
  videoMaxMb?: number
  /** `true` only until the first request settles; later refreshes keep the current values. */
  loading: boolean
}

const PAID_PLANS_OFF: PublicConfigState = { paidPlansEnabled: false, individualsOnlyDefault: false, loading: false }

interface PublicConfigContextValue extends PublicConfigState {
  /** Asks the server again and resolves with the Terms version, or `null` when unknown. */
  refresh?: () => Promise<string | null>
}

export const PublicConfigContext = createContext<PublicConfigContextValue>({
  ...PAID_PLANS_OFF,
  refresh: async () => null,
})

export function PublicConfigProvider({
  children,
  initialValue,
}: {
  children: React.ReactNode
  /** Fixed value that skips fetching (tests). */
  initialValue?: Partial<PublicConfigState>
}) {
  const [state, setState] = useState<PublicConfigState>(() =>
    initialValue ? { ...PAID_PLANS_OFF, ...initialValue } : { ...PAID_PLANS_OFF, loading: true },
  )
  const fixed = initialValue !== undefined
  const refreshRef = useRef<() => Promise<string | null>>(async () => initialValue?.termsVersion ?? null)
  const refreshNow = useCallback(() => refreshRef.current(), [])

  useEffect(() => {
    if (fixed) return
    let active = true
    let latest = 0

    const refresh = async (): Promise<string | null> => {
      const request = ++latest
      try {
        const config = await getPublicConfig()
        const version = config?.termsVersion ?? null
        if (!active || request !== latest) return version
        setState({
          paidPlansEnabled: config?.paidPlansEnabled === true,
          individualsOnlyDefault: config?.individualsOnlyDefault === true,
          minVersionIos: config?.minVersionIos ?? null,
          minVersionAndroid: config?.minVersionAndroid ?? null,
          storeUrlIos: config?.storeUrlIos ?? null,
          storeUrlAndroid: config?.storeUrlAndroid ?? null,
          termsVersion: version,
          videoMaxSeconds: config?.videoMaxSeconds,
          videoMaxMb: config?.videoMaxMb,
          loading: false,
        })
        return version
      } catch {
        if (!active || request !== latest) return null
        // Keep the last known values so a network blip does not eject a checkout or reshuffle the feed.
        setState((prev) => ({ ...prev, loading: false }))
        return null
      }
    }
    refreshRef.current = refresh

    void refresh()
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') void refresh()
    })
    return () => {
      active = false
      subscription?.remove()
    }
  }, [fixed])

  return (
    <PublicConfigContext.Provider value={{ ...state, refresh: refreshNow }}>{children}</PublicConfigContext.Provider>
  )
}

export function usePublicConfig(): PublicConfigContextValue {
  return useContext(PublicConfigContext)
}
