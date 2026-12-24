import React, { useEffect, useState } from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { KeyboardSafeScrollView, KeyboardSafeView } from '@/components/ui/KeyboardSafeView'
import { Card } from '@/components/ui/Primitives'
import { useAuth } from '@/contexts/AuthContext'
import { useI18n } from '@/contexts/I18nContext'
import { ApiRequestError } from '@/lib/api/http'
import { useLanguageSwitch } from '@/hooks/useLanguageSwitch'
import { rtlText } from '@/lib/i18n/rtl-style'
import { resendEmailOtp, verifyEmailOtp } from '@/lib/services/auth.service'
import { describeApiError } from '@/lib/utils/auth-errors'
import { colors, fonts, spacing } from '@/lib/theme'
import { sanitizeReturnTo } from '@/lib/utils/listing-display'

const DEFAULT_COOLDOWN_SECONDS = 60

function parseCooldown(raw?: string): number {
  const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

export default function VerifyEmailScreen() {
  const router = useRouter()
  const { signIn } = useAuth()
  const { t, isRTL } = useI18n()
  const switchLanguage = useLanguageSwitch()
  const params = useLocalSearchParams<{ email?: string; cooldown?: string; returnTo?: string }>()
  const returnTo = sanitizeReturnTo(params.returnTo)

  const email = typeof params.email === 'string' ? params.email.trim() : ''

  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [resending, setResending] = useState(false)
  const [cooldown, setCooldown] = useState<number>(() => parseCooldown(params.cooldown))
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  const mapOtpError = (err: unknown): string => {
    if (err instanceof ApiRequestError) {
      if (err.code === 'OTP_INVALID_OR_EXPIRED') return t('auth.otpInvalidOrExpired')
      if (err.code === 'OTP_RATE_LIMITED') return t('auth.otpRateLimited')
    }
    return describeApiError(err, t)
  }

  const handleCodeChange = (value: string) => {
    const digitsOnly = value.replace(/\D/g, '').slice(0, 6)
    setCode(digitsOnly)
    if (errorMsg) setErrorMsg(null)
  }

  const canSubmit = email.length > 0 && code.length === 6 && !busy
  const canResend = email.length > 0 && cooldown === 0 && !resending && !busy

  const handleVerify = async () => {
    if (!canSubmit) return
    setBusy(true)
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      const session = await verifyEmailOtp({ email, code })
      await signIn(session)
      if (session.user?.requiresProfileCompletion) {
        router.replace(
          (returnTo ? { pathname: '/(auth)/complete-profile', params: { returnTo } } : '/(auth)/complete-profile') as Href,
        )
      } else if (returnTo) {
        router.dismissTo(returnTo as Href)
      } else {
        router.replace('/(tabs)')
      }
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'OTP_RATE_LIMITED') {
        setCooldown(DEFAULT_COOLDOWN_SECONDS)
      }
      setErrorMsg(mapOtpError(err))
    } finally {
      setBusy(false)
    }
  }

  const handleResend = async () => {
    if (!canResend) return
    setResending(true)
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      const res = await resendEmailOtp({ email })
      setCooldown(res.cooldownSeconds > 0 ? res.cooldownSeconds : DEFAULT_COOLDOWN_SECONDS)
      if (res.sent) {
        setStatusMsg(t('auth.resendSuccess'))
      }
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'OTP_RATE_LIMITED') {
        setCooldown(DEFAULT_COOLDOWN_SECONDS)
      }
      setErrorMsg(mapOtpError(err))
    } finally {
      setResending(false)
    }
  }

  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <KeyboardSafeView hasBottomSafeArea>
        <KeyboardSafeScrollView contentContainerStyle={s.scroll}>
          <View style={s.topBar}>
            <TouchableOpacity onPress={() => void switchLanguage()}>
              <Text style={s.langBtn}>{t('auth.switchLang')}</Text>
            </TouchableOpacity>
          </View>

          <View style={s.brandHeader}>
            <Text style={[s.brandTitle, rtlText(isRTL)]}>{t('brand.name')}</Text>
            <Text style={[s.brandTagline, rtlText(isRTL)]}>{t('brand.tagline')}</Text>
          </View>

          <Card style={{ gap: spacing.sm }}>
            <Text style={[s.title, rtlText(isRTL)]}>{t('auth.verifyEmailTitle')}</Text>
            <Text style={[s.subtitle, rtlText(isRTL)]}>{t('auth.verifyEmailSubtitle', { email })}</Text>

            {errorMsg ? <Text style={[s.error, rtlText(isRTL)]}>{errorMsg}</Text> : null}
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

            <Button
              label={t('auth.verifyEmailBtn')}
              onPress={handleVerify}
              disabled={!canSubmit}
              loading={busy}
              testID="verify-otp-button"
            />

            <Button
              label={
                cooldown > 0
                  ? t('auth.resendCountdown', { seconds: cooldown })
                  : t('auth.resendCode')
              }
              tone="plain"
              onPress={handleResend}
              disabled={!canResend}
              loading={resending}
              testID="resend-otp-button"
            />

            <TouchableOpacity style={s.linkWrap} onPress={() =>
              router.replace(returnTo ? { pathname: '/(auth)/login', params: { returnTo } } : '/(auth)/login')
            }>
              <Text style={[s.linkTxt, rtlText(isRTL)]}>{t('auth.backToLogin')}</Text>
            </TouchableOpacity>
          </Card>
        </KeyboardSafeScrollView>
      </KeyboardSafeView>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.lg },
  topBar: { flexDirection: 'row', justifyContent: 'flex-end' },
  langBtn: { color: colors.primary, fontFamily: fonts.semibold, fontSize: 14 },
  brandHeader: {
    backgroundColor: '#CCFBF1',
    borderRadius: 14,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#99F6E4',
    gap: 4,
  },
  brandTitle: { fontFamily: fonts.display, fontSize: 22, color: colors.primary },
  brandTagline: { fontFamily: fonts.medium, fontSize: 13, color: colors.text },
  title: { fontFamily: fonts.display, fontSize: 22, color: colors.text, marginBottom: spacing.xs },
  subtitle: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted, marginBottom: spacing.xs },
  error: { color: colors.danger, fontSize: 13 },
  status: { color: colors.primary, fontFamily: fonts.medium, fontSize: 13 },
  linkWrap: { paddingTop: spacing.xs, alignItems: 'center' },
  linkTxt: { color: colors.primary, fontFamily: fonts.semibold, fontSize: 13 },
})
