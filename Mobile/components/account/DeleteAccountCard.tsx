import React, { useEffect, useState } from 'react'
import { Platform, StyleSheet, Text, View } from 'react-native'
import * as AppleAuthentication from 'expo-apple-authentication'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Card } from '@/components/ui/Primitives'
import { useI18n } from '@/contexts/I18nContext'
import { ApiRequestError } from '@/lib/api/http'
import { rtlText } from '@/lib/i18n/rtl-style'
import { deleteMyAccount, type DeleteAccountProof } from '@/lib/services/auth.service'
import { getFreshProof, type ReauthProvider } from '@/lib/services/reauth.service'
import { hasSignedInWithApple } from '@/lib/storage/apple-link'
import { colors, fonts, spacing } from '@/lib/theme'
import { describeAuthError } from '@/lib/utils/auth-errors'

interface Props {
  userId?: string
  email?: string
  /** `undefined` while unknown: every way of proving identity is then offered. */
  hasPassword: boolean | undefined
  onSetPassword: () => void
  onDeleted: () => Promise<void>
}

/** Confirmed inline (not with `Alert`, which does nothing on web). */
export function DeleteAccountCard({ userId, email, hasPassword, onSetPassword, onDeleted }: Props) {
  const { t, isRTL } = useI18n()
  const [confirming, setConfirming] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState<'password' | ReauthProvider | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [appleAvailable, setAppleAvailable] = useState(false)

  // Native Google sign-in does not run in the web build.
  const googleAvailable = Platform.OS !== 'web' && Boolean(process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim())

  useEffect(() => {
    if (Platform.OS !== 'ios') return
    let active = true
    void AppleAuthentication.isAvailableAsync()
      .then((available) => {
        if (active) setAppleAvailable(available)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  // Apple accounts must be deleted with Apple's code, so the password is only the fallback
  // after Apple refused (the hint can be stale: another Apple ID on this device).
  const [rememberedApple, setRememberedApple] = useState(false)
  const [appleRefused, setAppleRefused] = useState(false)
  useEffect(() => {
    if (!userId) return
    let active = true
    void hasSignedInWithApple(userId).then((linked) => {
      if (active) setRememberedApple(linked)
    })
    return () => {
      active = false
    }
  }, [userId])

  const appleLinked = appleAvailable && (rememberedApple || Boolean(email?.endsWith('@privaterelay.appleid.com')))
  const showPassword = hasPassword !== false && (!appleLinked || appleRefused)
  const showSocial = hasPassword !== true || appleLinked

  const run = async (kind: 'password' | ReauthProvider) => {
    if (busy) return
    setBusy(kind)
    setErrorMsg(null)
    try {
      let proof: DeleteAccountProof
      if (kind === 'password') {
        proof = { password }
      } else {
        let fresh: DeleteAccountProof | null
        try {
          fresh = await getFreshProof(kind)
        } catch {
          if (kind === 'apple') setAppleRefused(true)
          setErrorMsg(t('auth.oauthTokenInvalid'))
          return
        }
        if (!fresh) return
        proof = fresh
      }
      await deleteMyAccount(proof)
      await onDeleted()
    } catch (err) {
      if (kind === 'apple' && err instanceof ApiRequestError && err.code === 'REAUTH_FAILED') setAppleRefused(true)
      setErrorMsg(describeAuthError(err, t))
    } finally {
      setBusy(null)
    }
  }

  const cancel = () => {
    setConfirming(false)
    setPassword('')
    setErrorMsg(null)
  }

  return (
    <Card style={{ gap: spacing.sm, borderColor: colors.danger }}>
      <Text style={[s.title, rtlText(isRTL)]}>{t('account.deleteTitle')}</Text>
      <Text style={[s.muted, rtlText(isRTL)]}>{t('account.deleteDesc')}</Text>
      {errorMsg ? (
        <Text style={[s.error, rtlText(isRTL)]} testID="delete-account-error">
          {errorMsg}
        </Text>
      ) : null}

      {!confirming ? (
        <Button
          label={t('account.deleteTitle')}
          tone="danger"
          onPress={() => setConfirming(true)}
          testID="delete-account-button"
        />
      ) : (
        <View style={{ gap: spacing.xs }}>
          {showPassword ? (
            <>
              <Text style={[s.muted, rtlText(isRTL)]}>{t('account.delete.passwordPrompt')}</Text>
              <Input
                label={t('auth.password')}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                textContentType="password"
                testID="delete-password-input"
              />
              <Button
                label={t('account.deleteConfirm')}
                tone="danger"
                onPress={() => void run('password')}
                loading={busy === 'password'}
                disabled={busy !== null || password.length === 0}
                testID="delete-confirm-password-button"
              />
            </>
          ) : null}
          {showSocial && (googleAvailable || appleAvailable) ? (
            <>
              <Text style={[s.muted, rtlText(isRTL)]}>{t('account.delete.socialPrompt')}</Text>
              {appleAvailable ? (
                <Button
                  label={t('account.delete.withApple')}
                  tone="danger"
                  onPress={() => void run('apple')}
                  loading={busy === 'apple'}
                  disabled={busy !== null}
                  testID="delete-confirm-apple-button"
                />
              ) : null}
              {googleAvailable && hasPassword !== true ? (
                <Button
                  label={t('account.delete.withGoogle')}
                  tone="danger"
                  onPress={() => void run('google')}
                  loading={busy === 'google'}
                  disabled={busy !== null}
                  testID="delete-confirm-google-button"
                />
              ) : null}
            </>
          ) : null}
          {hasPassword === false ? (
            <>
              {/* The linked provider may be one this device cannot use (e.g. Apple on Android). */}
              <Text style={[s.muted, rtlText(isRTL)]}>{t('account.delete.noProvider')}</Text>
              <Button
                label={t('account.setPassword')}
                tone="plain"
                onPress={onSetPassword}
                disabled={busy !== null}
                testID="delete-set-password-button"
              />
            </>
          ) : null}
          <Button label={t('common.cancel')} tone="plain" onPress={cancel} disabled={busy !== null} />
        </View>
      )}
    </Card>
  )
}

const s = StyleSheet.create({
  title: { fontFamily: fonts.semibold, fontSize: 15, color: colors.danger },
  muted: { fontSize: 13, color: colors.textMuted },
  error: { color: colors.danger, fontSize: 13 },
})
