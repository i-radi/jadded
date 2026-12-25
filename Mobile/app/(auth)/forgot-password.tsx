import React, { useState } from 'react'
import { StyleSheet, Text, TouchableOpacity } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { AuthScreenLayout } from '@/components/auth/AuthScreenLayout'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { useAuth } from '@/contexts/AuthContext'
import { useI18n } from '@/contexts/I18nContext'
import { rtlText } from '@/lib/i18n/rtl-style'
import { forgotPassword } from '@/lib/services/auth.service'
import { colors, fonts, spacing } from '@/lib/theme'
import { describeAuthError } from '@/lib/utils/auth-errors'
import { isValidEmail } from '@/lib/utils/format'

export default function ForgotPasswordScreen() {
  const router = useRouter()
  const { session } = useAuth()
  const { t, isRTL } = useI18n()
  const params = useLocalSearchParams<{ email?: string }>()

  const [email, setEmail] = useState(typeof params.email === 'string' ? params.email.trim() : '')
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  // Set once the request succeeds. The wording never depends on whether the account exists.
  const [sent, setSent] = useState<{ email: string; cooldownSeconds: number } | null>(null)

  const emailError = email.length > 0 && !isValidEmail(email) ? t('auth.emailInvalid') : null
  const canSubmit = isValidEmail(email) && !busy

  const handleSubmit = async () => {
    if (!canSubmit) return
    setBusy(true)
    setErrorMsg(null)
    try {
      const address = email.trim()
      const res = await forgotPassword({ email: address })
      setSent({ email: address, cooldownSeconds: res.cooldownSeconds })
    } catch (err) {
      setErrorMsg(describeAuthError(err, t))
    } finally {
      setBusy(false)
    }
  }

  const handleContinue = () => {
    if (!sent) return
    router.push({
      pathname: '/(auth)/reset-password',
      params: { email: sent.email, cooldown: String(sent.cooldownSeconds) },
    })
  }

  return (
    <AuthScreenLayout title={t('auth.forgot.title')}>
      {errorMsg ? <Text style={[s.error, rtlText(isRTL)]}>{errorMsg}</Text> : null}
      {sent ? (
        <>
          <Text style={[s.status, rtlText(isRTL)]} testID="forgot-confirmation">
            {t('auth.forgot.sent', { email: sent.email })}
          </Text>
          <Button label={t('auth.forgot.enterCode')} onPress={handleContinue} testID="forgot-continue-button" />
          <Button label={t('auth.forgot.changeEmail')} tone="plain" onPress={() => setSent(null)} />
        </>
      ) : (
        <>
          <Text style={[s.subtitle, rtlText(isRTL)]}>{t('auth.forgot.subtitle')}</Text>
          <Input
            label={t('auth.email')}
            value={email}
            onChangeText={setEmail}
            error={emailError}
            keyboardType="email-address"
            autoCapitalize="none"
            testID="forgot-email-input"
          />
          <Button
            label={t('auth.forgot.submit')}
            onPress={handleSubmit}
            disabled={!canSubmit}
            loading={busy}
            testID="forgot-submit-button"
          />
        </>
      )}
      <TouchableOpacity
        style={s.linkWrap}
        onPress={() => (session ? router.back() : router.dismissTo('/(auth)/login'))}
      >
        <Text style={[s.linkTxt, rtlText(isRTL)]}>{session ? t('common.back') : t('auth.backToLogin')}</Text>
      </TouchableOpacity>
    </AuthScreenLayout>
  )
}

const s = StyleSheet.create({
  subtitle: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted, marginBottom: spacing.xs },
  error: { color: colors.danger, fontSize: 13 },
  status: { color: colors.text, fontFamily: fonts.medium, fontSize: 14, lineHeight: 22 },
  linkWrap: { paddingTop: spacing.xs, alignItems: 'center' },
  linkTxt: { color: colors.primary, fontFamily: fonts.semibold, fontSize: 13 },
})
