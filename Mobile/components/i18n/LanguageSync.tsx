import { useCallback, useEffect, useRef } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { useI18n, type Language } from '@/contexts/I18nContext'
import { ensureNotificationChannels } from '@/lib/push/push-notifications'
import { getMe, updateLanguage } from '@/lib/services/auth.service'

/**
 * Renders nothing. Keeps the account's language in step with this device: at sign-in (and on
 * launch with a stored session) a device with its own pick sends it to the account, and a
 * device without one adopts the account's. Later switches are sent as they happen. Failures
 * are silent. Also keeps the Android notification channels named in the current language.
 */
export function LanguageSync() {
  const { session } = useAuth()
  const { lang, choice, adoptLang } = useI18n()
  const userId = session ? (session.user?.id ?? '') : null

  const userIdRef = useRef(userId)
  userIdRef.current = userId
  const choiceRef = useRef(choice)
  choiceRef.current = choice
  const storedRef = useRef(session?.user?.preferredLanguage)
  storedRef.current = session?.user?.preferredLanguage

  const reconciledUserRef = useRef<string | null>(null)
  // Sends run one after another so the last pick is the one the server keeps.
  const queueRef = useRef<Promise<unknown>>(Promise.resolve())

  const push = useCallback((forUser: string, language: Language) => {
    queueRef.current = queueRef.current
      .then(() => (userIdRef.current === forUser ? updateLanguage(language) : null))
      .catch(() => {})
  }, [])

  const reconcile = useCallback(
    async (forUser: string) => {
      // The stored session can be old: the language may have changed on the web since.
      let account = storedRef.current
      try {
        account = (await getMe()).preferredLanguage ?? account
      } catch {
        // Offline: use what the session remembers.
      }
      if (userIdRef.current !== forUser) return
      const picked = choiceRef.current
      if (picked) {
        if (picked !== account) push(forUser, picked)
      } else if (account) {
        adoptLang(account)
      }
    },
    [adoptLang, push],
  )

  useEffect(() => {
    if (userId === null) {
      reconciledUserRef.current = null
    } else if (reconciledUserRef.current !== userId) {
      reconciledUserRef.current = userId
      void reconcile(userId)
    } else if (choice) {
      push(userId, choice)
    }
  }, [userId, choice, reconcile, push])

  useEffect(() => {
    void ensureNotificationChannels()
  }, [lang])

  return null
}
