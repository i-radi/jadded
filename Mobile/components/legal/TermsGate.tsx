import React, { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, Modal, ScrollView, StyleSheet, Text, View } from 'react-native'
import { LegalLink } from '@/components/legal/LegalLink'
import { Button } from '@/components/ui/Button'
import { useForceUpdate } from '@/components/update/ForceUpdateGate'
import { useAuth } from '@/contexts/AuthContext'
import { useI18n } from '@/contexts/I18nContext'
import { usePublicConfig } from '@/contexts/PublicConfigContext'
import { ApiRequestError } from '@/lib/api/http'
import { getSession } from '@/lib/api/session'
import { rtlText } from '@/lib/i18n/rtl-style'
import { acceptTerms, getMe } from '@/lib/services/auth.service'
import { colors, fonts, radii, spacing } from '@/lib/theme'
import { describeApiError } from '@/lib/utils/auth-errors'

/**
 * Asks a signed-in user, once per version, to accept the Terms and Privacy Policy. `/me` is
 * read at sign-in, at launch and on return to the app, so a new version reaches everyone.
 */
export function TermsGate() {
  const { session, user, updateUser, signOut } = useAuth()
  const { t, isRTL } = useI18n()
  const { termsVersion, refresh: refreshConfig } = usePublicConfig()
  const { blocked: updateRequired } = useForceUpdate()

  const [busy, setBusy] = useState<'accept' | 'logout' | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const userId = session ? (user?.id ?? null) : null
  const updateUserRef = useRef(updateUser)
  updateUserRef.current = updateUser
  // Bumped by an accept so that an older `/me` answer cannot bring the question back.
  const generationRef = useRef(0)

  const check = useCallback(async (forUser: string) => {
    const generation = generationRef.current
    try {
      const required = (await getMe())?.requiresTermsAcceptance
      const current = getSession()?.user
      // Signed out or switched account meanwhile: writing would bring the old session back.
      if (generation !== generationRef.current || current?.id !== forUser) return
      if (required === undefined || required === Boolean(current.requiresTermsAcceptance)) return
      await updateUserRef.current({ ...current, requiresTermsAcceptance: required })
    } catch {
      // Offline: the stored answer stands until the next check.
    }
  }, [])

  useEffect(() => {
    setErrorMsg(null)
    if (!userId) return
    void check(userId)
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') void check(userId)
    })
    return () => subscription?.remove()
  }, [userId, check])

  if (!userId || user?.requiresTermsAcceptance !== true || updateRequired) return null

  const accept = async () => {
    setBusy('accept')
    setErrorMsg(null)
    try {
      const version = termsVersion ?? (await refreshConfig?.()) ?? null
      if (!version) {
        setErrorMsg(t('legal.err.acceptanceRequired'))
        return
      }
      const updated = await acceptTerms(version)
      generationRef.current += 1
      const current = getSession()?.user
      if (current?.id !== userId) return
      await updateUserRef.current({ ...current, ...updated, requiresTermsAcceptance: false })
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'TERMS_VERSION_OUTDATED') await refreshConfig?.()
      setErrorMsg(describeApiError(err, t))
    } finally {
      setBusy(null)
    }
  }

  const logOut = async () => {
    setBusy('logout')
    try {
      await signOut()
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => {}}>
      <View style={s.backdrop}>
        <ScrollView style={s.box} contentContainerStyle={s.content} testID="terms-gate">
          <Text style={[s.title, rtlText(isRTL)]}>{t('legal.gate.title')}</Text>
          <Text style={[s.body, rtlText(isRTL)]}>{t('legal.gate.body')}</Text>
          <LegalLink page="terms" />
          <LegalLink page="privacy" />
          <LegalLink page="delete-account" />
          {errorMsg ? (
            <Text style={[s.error, rtlText(isRTL)]} testID="terms-gate-error">
              {errorMsg}
            </Text>
          ) : null}
          <Button
            label={t('legal.gate.accept')}
            onPress={() => void accept()}
            loading={busy === 'accept'}
            disabled={busy !== null}
            testID="terms-accept"
          />
          <Button
            label={t('legal.gate.logout')}
            tone="plain"
            onPress={() => void logOut()}
            loading={busy === 'logout'}
            disabled={busy !== null}
            testID="terms-logout"
          />
        </ScrollView>
      </View>
    </Modal>
  )
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
  },
  box: { width: '100%', maxWidth: 420, flexGrow: 0, borderRadius: radii.lg, backgroundColor: colors.surface },
  content: { gap: spacing.sm, padding: spacing.lg },
  title: { fontFamily: fonts.display, fontSize: 18, color: colors.text },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.textMuted },
  error: { color: colors.danger, fontSize: 13 },
})
