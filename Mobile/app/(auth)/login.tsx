import React, { useState } from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { SocialAuthButtons } from '@/components/auth/SocialAuthButtons'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { KeyboardSafeScrollView, KeyboardSafeView } from '@/components/ui/KeyboardSafeView'
import { Card } from '@/components/ui/Primitives'
import { useAuth } from '@/contexts/AuthContext'
import { useI18n } from '@/contexts/I18nContext'
import { ApiRequestError } from '@/lib/api/http'
import { rtlText } from '@/lib/i18n/rtl-style'
import { login } from '@/lib/services/auth.service'
import { colors, fonts, spacing } from '@/lib/theme'
import { describeAuthError } from '@/lib/utils/auth-errors'
import { isValidEmail } from '@/lib/utils/format'
import { sanitizeReturnTo } from '@/lib/utils/listing-display'

export default function LoginScreen() {
  const router = useRouter()
  const { signIn } = useAuth()
  const { t, lang, setLang, isRTL } = useI18n()
  // Set when a guest was sent here from a gated action (contact, favorite) so we can go back.
  const params = useLocalSearchParams<{ returnTo?: string; passwordReset?: string }>()
  const returnTo = sanitizeReturnTo(params.returnTo)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const emailError = email.length > 0 && !isValidEmail(email) ? t('auth.emailInvalid') : null
  const canSubmit = isValidEmail(email) && password.length >= 8 && !busy

  const handleLogin = async () => {
    setBusy(true)
    setErrorMsg(null)
    try {
      const session = await login({ email: email.trim(), password })
      await signIn(session)
      if (returnTo) {
        router.dismissTo(returnTo as Href)
      } else {
        router.replace('/(tabs)')
      }
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'EMAIL_VERIFICATION_REQUIRED') {
        if (returnTo) {
          // Replace, so no login screen is left behind when registration ends on `returnTo`.
          router.replace({ pathname: '/(auth)/verify-email', params: { email: email.trim(), returnTo } })
        } else {
          router.push({ pathname: '/(auth)/verify-email', params: { email: email.trim() } })
        }
        return
      }
      if (err instanceof ApiRequestError && err.code === 'USER_BANNED') {
        setErrorMsg(t('auth.userBanned'))
        return
      }
      if (err instanceof ApiRequestError && err.code === 'TOO_MANY_ATTEMPTS') {
        setErrorMsg(describeAuthError(err, t))
        return
      }
      setErrorMsg(err instanceof Error ? err.message : t('common.errorGeneric'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <KeyboardSafeView hasBottomSafeArea>
        <KeyboardSafeScrollView contentContainerStyle={s.scroll}>
          <View style={s.topBar}>
            <TouchableOpacity onPress={() => setLang(lang === 'en' ? 'ar' : 'en')}>
              <Text style={s.langBtn}>{t('auth.switchLang')}</Text>
            </TouchableOpacity>
          </View>

          <View style={s.brandHeader}>
            <Text style={[s.brandTitle, rtlText(isRTL)]}>{t('brand.name')}</Text>
            <Text style={[s.brandTagline, rtlText(isRTL)]}>{t('brand.tagline')}</Text>
          </View>

          <Card style={{ gap: spacing.sm }}>
            <Text style={[s.title, rtlText(isRTL)]}>{t('auth.loginTitle')}</Text>
            {params.passwordReset === '1' && !errorMsg ? (
              <Text style={[s.success, rtlText(isRTL)]} testID="password-reset-success">
                {t('auth.reset.success')}
              </Text>
            ) : null}
            <SocialAuthButtons returnTo={returnTo} />
            {errorMsg ? (
              <Text style={[s.error, rtlText(isRTL)]} testID="login-error">
                {errorMsg}
              </Text>
            ) : null}
            <Input
              label={t('auth.email')}
              value={email}
              onChangeText={setEmail}
              error={emailError}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <Input
              label={t('auth.password')}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />
            <TouchableOpacity
              onPress={() =>
                router.push({
                  pathname: '/(auth)/forgot-password',
                  params: isValidEmail(email) ? { email: email.trim() } : {},
                })
              }
              testID="forgot-password-link"
            >
              <Text style={[s.linkTxt, rtlText(isRTL)]}>{t('auth.forgot.link')}</Text>
            </TouchableOpacity>
            <Button label={t('auth.signIn')} onPress={handleLogin} disabled={!canSubmit} loading={busy} />
            <TouchableOpacity
              style={s.linkWrap}
              onPress={() =>
                returnTo
                  ? router.replace({ pathname: '/(auth)/register', params: { returnTo } })
                  : router.push('/(auth)/register')
              }
              testID="register-link"
            >
              <Text style={[s.linkTxt, rtlText(isRTL)]}>{t('auth.noAccount')}</Text>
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
  error: { color: colors.danger, fontSize: 13 },
  success: { color: colors.primary, fontFamily: fonts.medium, fontSize: 13 },
  linkWrap: { paddingTop: spacing.xs, alignItems: 'center' },
  linkTxt: { color: colors.primary, fontFamily: fonts.semibold, fontSize: 13 },
})
