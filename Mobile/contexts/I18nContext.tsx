import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { ar } from '@/lib/i18n/ar'
import { en, type TranslationKey } from '@/lib/i18n/en'
import { applyDirection, clearReloadGuard } from '@/lib/i18n/direction'
import {
  loadAppliedLanguage,
  loadLanguageChoice,
  saveAppliedLanguage,
  saveLanguageChoice,
  setCurrentLanguage,
  type Language,
} from '@/lib/i18n/language'

export type { Language }

interface I18nContextValue {
  lang: Language
  isRTL: boolean
  /** The language picked on this device, or `null` when nobody ever picked one. */
  choice: Language | null
  /** An explicit pick by the user: applied and remembered on this device. */
  setLang: (lang: Language) => void
  /** Applies the account's language without turning it into this device's own pick. */
  adoptLang: (lang: Language) => void
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'ar',
  isRTL: true,
  choice: null,
  setLang: () => {},
  adoptLang: () => {},
  t: (key) => ar[key] ?? en[key],
})

/** Passing `initialLang` skips restoring the stored choice. */
export function I18nProvider({ children, initialLang }: { children: React.ReactNode; initialLang?: Language }) {
  const [lang, setLangState] = useState<Language>(() => {
    setCurrentLanguage(initialLang ?? 'ar')
    return initialLang ?? 'ar'
  })
  const [choice, setChoice] = useState<Language | null>(null)
  const [ready, setReady] = useState(initialLang !== undefined)
  const isRTL = lang === 'ar'

  // Storage writes of an explicit pick; they must land before any reload.
  const pendingRef = useRef<Promise<unknown>>(Promise.resolve())
  const directionRef = useRef<Promise<unknown>>(Promise.resolve())
  const langRef = useRef(lang)
  langRef.current = lang

  const adoptLang = useCallback((next: Language) => {
    setCurrentLanguage(next)
    setLangState(next)
  }, [])

  const setLang = useCallback(
    (next: Language) => {
      adoptLang(next)
      setChoice(next)
      pendingRef.current = Promise.all([saveLanguageChoice(next), clearReloadGuard()])
    },
    [adoptLang],
  )

  useEffect(() => {
    if (initialLang !== undefined) return
    void Promise.all([loadAppliedLanguage(), loadLanguageChoice()]).then(([applied, stored]) => {
      const next = applied ?? stored
      if (next) adoptLang(next)
      if (stored) setChoice(stored)
      setReady(true)
    })
  }, [initialLang, adoptLang])

  useEffect(() => {
    if (!ready) return
    directionRef.current = directionRef.current
      .then(async () => {
        await pendingRef.current
        if (langRef.current !== lang) return
        if (await saveAppliedLanguage(lang)) await applyDirection(lang)
      })
      .catch(() => {})
  }, [lang, ready])

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) => {
      const dict = lang === 'ar' ? ar : en
      let text: string = dict[key] ?? en[key] ?? key
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          text = text.replace(`{{${k}}}`, String(v))
        }
      }
      return text
    },
    [lang],
  )

  // Nothing renders (and so nothing is requested) in the wrong language while restoring.
  if (!ready) return null

  return (
    <I18nContext.Provider value={{ lang, isRTL, choice, setLang, adoptLang, t }}>
      {children}
    </I18nContext.Provider>
  )
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext)
}
