import { useCallback } from 'react'
import { useI18n } from '@/contexts/I18nContext'
import { willRestartFor } from '@/lib/i18n/direction'
import { confirm } from '@/lib/ui/dialog'

/** The language toggle: warns first when the switch restarts the app. */
export function useLanguageSwitch(): () => Promise<void> {
  const { lang, setLang, t } = useI18n()

  return useCallback(async () => {
    const next = lang === 'en' ? 'ar' : 'en'
    if (willRestartFor(next)) {
      const agreed = await confirm({
        title: t('language.restartTitle'),
        message: t('language.restartMessage'),
        confirmLabel: t('language.restartConfirm'),
        cancelLabel: t('common.cancel'),
      })
      if (!agreed) return
    }
    setLang(next)
  }, [lang, setLang, t])
}
