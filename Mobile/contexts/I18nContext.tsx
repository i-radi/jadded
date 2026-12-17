import React, { createContext, useCallback, useContext, useState } from 'react'
import { ar } from '@/lib/i18n/ar'
import { en, type TranslationKey } from '@/lib/i18n/en'

export type Language = 'en' | 'ar'

interface I18nContextValue {
  lang: Language
  isRTL: boolean
  setLang: (lang: Language) => void
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'ar',
  isRTL: true,
  setLang: () => {},
  t: (key) => ar[key] ?? en[key],
})

export function I18nProvider({ children, initialLang = 'ar' }: { children: React.ReactNode; initialLang?: Language }) {
  const [lang, setLang] = useState<Language>(initialLang)
  const isRTL = lang === 'ar'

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

  return (
    <I18nContext.Provider value={{ lang, isRTL, setLang, t }}>
      {children}
    </I18nContext.Provider>
  )
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext)
}
