import React, { createContext, useContext, useEffect, useState } from 'react'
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
  /** `true` only until the first request settles; later refreshes keep the current values. */
  loading: boolean
}

const PAID_PLANS_OFF: PublicConfigState = { paidPlansEnabled: false, individualsOnlyDefault: false, loading: false }

export const PublicConfigContext = createContext<PublicConfigState>(PAID_PLANS_OFF)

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

  useEffect(() => {
    if (fixed) return
    let active = true
    let latest = 0

    const refresh = async () => {
      const request = ++latest
      try {
        const config = await getPublicConfig()
        if (!active || request !== latest) return
        setState({
          paidPlansEnabled: config?.paidPlansEnabled === true,
          individualsOnlyDefault: config?.individualsOnlyDefault === true,
          minVersionIos: config?.minVersionIos ?? null,
          minVersionAndroid: config?.minVersionAndroid ?? null,
          storeUrlIos: config?.storeUrlIos ?? null,
          storeUrlAndroid: config?.storeUrlAndroid ?? null,
          loading: false,
        })
      } catch {
        if (!active || request !== latest) return
        // Keep the last known values so a network blip does not eject a checkout or reshuffle the feed.
        setState((prev) => ({ ...prev, loading: false }))
      }
    }

    void refresh()
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') void refresh()
    })
    return () => {
      active = false
      subscription?.remove()
    }
  }, [fixed])

  return <PublicConfigContext.Provider value={state}>{children}</PublicConfigContext.Provider>
}

export function usePublicConfig(): PublicConfigState {
  return useContext(PublicConfigContext)
}
