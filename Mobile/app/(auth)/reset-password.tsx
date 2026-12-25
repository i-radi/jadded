import React, { useState } from 'react'
import { StyleSheet, Text, TouchableOpacity } from 'react-native'
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router'
import { AuthScreenLayout } from '@/components/auth/AuthScreenLayout'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { useAuth } from '@/contexts/AuthContext'
import { useI18n } from '@/contexts/I18nContext'
import { useCountdown } from '@/hooks/useCountdown'
import { rtlText } from '@/lib/i18n/rtl-style'
import { forgotPassword, resetPassword } from '@/lib/services/auth.service'
import { colors, fonts, spacing } from '@/lib/theme'
import { describeAuthError } from '@/lib/utils/auth-errors'
import { isValidPassword } from '@/lib/utils/password'

const DEFAULT_COOLDOWN_SECONDS = 60

export default function ResetPasswordScreen() {
  const router = useRouter()
  const { session, signOut } = useAuth()
  const { t, isRTL } = useI18n()
  const params = useLocalSearchParams<{ email?: string; cooldown?: string }>()
  const email = typeof params.email === 'string' ? params.email.trim() : ''

  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [resending, setResending] = useState(false)
  const [cooldown, setCooldown] = useCountdown(Number.parseInt(params.cooldown ?? '', 10) || 0)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)

  if (!email) return <Redirect href="/(auth)/forgot-password" />

  const passwordError =
    newPassword.length > 0 && !isValidPassword(newPassword) ? t('auth.passwordRule') : null
  const canSubmit = code.length === 6 && isValidPassword(newPassword) && !busy
  const canResend = cooldown === 0 && !resending && !busy

  const handleCodeChange = (value: string) => {
    setCode(value.replace(/\D/g, '').slice(0, 6))
    if (errorMsg) setErrorMsg(null)
  }

  const handleReset = async () => {
    if (!canSubmit) return
    setBusy(true)
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      await resetPassword({ email, code, newPassword })
    } catch (err) {
      setErrorMsg(describeAuthError(err, t))
      setBusy(false)
      return
    }
    // The reset revoked every session of this account, so drop the local one if it is the same account.
    const signedInEmail = session?.user?.email
    if (session && (!signedInEmail || signedInEmail.toLowerCase() === email.toLowerCase())) {
      await signOut().catch(() => {})
    }
    router.dismissTo({ pathname: '/(auth)/login', params: { passwordReset: '1' } })
  }

  const handleResend = async () => {
    if (!canResend) return
    setResending(true)
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      const res = await forgotPassword({ email })
      setCooldown(res.cooldownSeconds > 0 ? res.cooldownSeconds : DEFAULT_COOLDOWN_SECONDS)
      setStatusMsg(t('auth.forgot.sent', { email }))
    } catch (err) {
      setErrorMsg(describeAuthError(err, t))
    } finally {
      setResending(false)
    }
  }

  return (
    <AuthScreenLayout title={t('auth.reset.title')}>
      <Text style={[s.subtitle, rtlText(isRTL)]}>{t('auth.reset.subtitle', { email })}</Text>
      {errorMsg ? (
        <Text style={[s.error, rtlText(isRTL)]} testID="reset-error">
          {errorMsg}
        </Text>
      ) : null}
      {statusMsg ? <Text style={[s.status, rtlText(isRTL)]}>{statusMsg}</Text> : null}

      <Input
        label={t('auth.otpLabel')}
        placeholder={t('auth.otpPlaceholder')}
        value={code}
        onChangeText={handleCodeChange}
        keyboardType="number-pad"
        maxLength={6}
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        testID="otp-input"
      />
      <Input
        label={t('auth.newPassword')}
        value={newPassword}
        onChangeText={setNewPassword}
        error={passwordError}
        secureTextEntry
        autoCapitalize="none"
        textContentType="newPassword"
        testID="new-password-input"
      />
      <Text style={[s.subtitle, rtlText(isRTL)]}>{t('auth.passwordRule')}</Text>

      <Button
        label={t('auth.reset.submit')}
        onPress={handleReset}
        disabled={!canSubmit}
        loading={busy}
        testID="reset-submit-button"
      />
      <Button
        label={cooldown > 0 ? t('auth.resendCountdown', { seconds: cooldown }) : t('auth.resendCode')}
        tone="plain"
        onPress={handleResend}
        disabled={!canResend}
        loading={resending}
        testID="resend-otp-button"
      />

      <TouchableOpacity style={s.linkWrap} onPress={() => router.dismissTo('/(auth)/login')}>
        <Text style={[s.linkTxt, rtlText(isRTL)]}>{t('auth.backToLogin')}</Text>
      </TouchableOpacity>
    </AuthScreenLayout>
  )
}

const s = StyleSheet.create({
  subtitle: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted, marginBottom: spacing.xs },
  error: { color: colors.danger, fontSize: 13 },
  status: { color: colors.primary, fontFamily: fonts.medium, fontSize: 13 },
  linkWrap: { paddingTop: spacing.xs, alignItems: 'center' },
  linkTxt: { color: colors.primary, fontFamily: fonts.semibold, fontSize: 13 },
})
