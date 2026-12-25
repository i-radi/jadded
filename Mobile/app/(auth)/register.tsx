import React, { useState } from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { SocialAuthButtons } from '@/components/auth/SocialAuthButtons'
import { TermsNotice } from '@/components/legal/TermsNotice'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { KeyboardSafeScrollView, KeyboardSafeView } from '@/components/ui/KeyboardSafeView'
import { Card } from '@/components/ui/Primitives'
import { useI18n } from '@/contexts/I18nContext'
import { usePublicConfig } from '@/contexts/PublicConfigContext'
import { ApiRequestError } from '@/lib/api/http'
import { useLanguageSwitch } from '@/hooks/useLanguageSwitch'
import { ltrText, rtlText } from '@/lib/i18n/rtl-style'
import { register as registerAccount, type UserAccountType } from '@/lib/services/auth.service'
import { describeApiError } from '@/lib/utils/auth-errors'
import { colors, fonts, spacing } from '@/lib/theme'
import { EGYPTIAN_MOBILE_REGEX } from '@/lib/utils/phone'
import { isValidEmail } from '@/lib/utils/format'
import { sanitizeReturnTo } from '@/lib/utils/listing-display'
import { isValidPassword } from '@/lib/utils/password'

export default function RegisterScreen() {
  const router = useRouter()
  const returnTo = sanitizeReturnTo(useLocalSearchParams<{ returnTo?: string }>().returnTo)
  const { t, isRTL } = useI18n()
  const switchLanguage = useLanguageSwitch()
  const { termsVersion, refresh: refreshConfig } = usePublicConfig()

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [accountType, setAccountType] = useState<UserAccountType>('Individual')
  const [showroomName, setShowroomName] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  // The number the server refused; the field error disappears once it is edited.
  const [takenPhone, setTakenPhone] = useState<string | null>(null)

  const emailError = email.length > 0 && !isValidEmail(email) ? t('auth.emailInvalid') : null
  const phoneValid = EGYPTIAN_MOBILE_REGEX.test(phoneNumber.trim())
  const phoneError =
    phoneNumber.length > 0 && !phoneValid
      ? t('auth.phoneInvalid')
      : takenPhone !== null && phoneNumber.trim() === takenPhone
        ? t('auth.err.phoneInUse')
        : null
  const passwordError = password.length > 0 && !isValidPassword(password) ? t('auth.passwordRule') : null
  const showroomValid = accountType === 'Individual' || showroomName.trim().length >= 2

  const canSubmit =
    fullName.trim().length >= 2 &&
    isValidEmail(email) &&
    phoneValid &&
    showroomValid &&
    isValidPassword(password) &&
    !busy

  const handleRegister = async () => {
    setBusy(true)
    setErrorMsg(null)
    setTakenPhone(null)
    try {
      const acceptedTermsVersion = termsVersion ?? (await refreshConfig?.()) ?? null
      const res = await registerAccount({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        phoneNumber: phoneNumber.trim(),
        accountType,
        showroomName: accountType === 'Merchant' ? showroomName.trim() : undefined,
        ...(acceptedTermsVersion ? { acceptedTermsVersion } : {}),
      })
      if (res.requiresEmailVerification) {
        router.replace({
          pathname: '/(auth)/verify-email',
          params: {
            email: res.email || email.trim(),
            cooldown: String(res.resendCooldownSeconds ?? 60),
            ...(returnTo ? { returnTo } : {}),
          },
        })
      }
    } catch (err) {
      // The Terms changed since the settings were read: fetch the new version for the next attempt.
      if (err instanceof ApiRequestError && err.code === 'TERMS_VERSION_OUTDATED') await refreshConfig?.()
      if (err instanceof ApiRequestError && err.code === 'PHONE_ALREADY_IN_USE') {
        setTakenPhone(phoneNumber.trim())
      } else if (err instanceof ApiRequestError && err.code === 'OTP_RATE_LIMITED') {
        setErrorMsg(t('auth.otpRateLimited'))
      } else {
        setErrorMsg(describeApiError(err, t))
      }
    } finally {
      setBusy(false)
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
            <Text style={[s.title, rtlText(isRTL)]}>{t('auth.registerTitle')}</Text>
            <SocialAuthButtons returnTo={returnTo} />
            {errorMsg ? <Text style={[s.error, rtlText(isRTL)]}>{errorMsg}</Text> : null}
            <Input
              label={t('auth.fullName')}
              value={fullName}
              onChangeText={setFullName}
            />
            <Input
              label={t('auth.email')}
              value={email}
              onChangeText={setEmail}
              error={emailError}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <Input
              label={t('auth.phone')}
              value={phoneNumber}
              onChangeText={setPhoneNumber}
              error={phoneError}
              keyboardType="phone-pad"
              style={ltrText}
            />

            <Text style={[s.label, rtlText(isRTL)]}>{t('auth.accountType')}</Text>
            <View style={s.chipRow}>
              <TouchableOpacity
                style={[s.chip, accountType === 'Individual' && s.chipActive]}
                onPress={() => setAccountType('Individual')}
              >
                <Text style={[s.chipTxt, accountType === 'Individual' && s.chipTxtActive]}>
                  {t('auth.individual')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.chip, accountType === 'Merchant' && s.chipActive]}
                onPress={() => setAccountType('Merchant')}
              >
                <Text style={[s.chipTxt, accountType === 'Merchant' && s.chipTxtActive]}>
                  {t('auth.merchant')}
                </Text>
              </TouchableOpacity>
            </View>

            {accountType === 'Merchant' ? (
              <>
                <Text style={[s.note, rtlText(isRTL)]} testID="merchant-signup-note">
                  {t('auth.merchantSignupNote')}
                </Text>
                <Input
                  label={t('auth.showroomName')}
                  value={showroomName}
                  onChangeText={setShowroomName}
                />
              </>
            ) : null}

            <Input
              label={t('auth.password')}
              value={password}
              onChangeText={setPassword}
              error={passwordError}
              secureTextEntry
            />
            <Button label={t('auth.register')} onPress={handleRegister} disabled={!canSubmit} loading={busy} />
            <TermsNotice />
            <TouchableOpacity style={s.linkWrap} onPress={() =>
              router.replace(returnTo ? { pathname: '/(auth)/login', params: { returnTo } } : '/(auth)/login')
            }>
              <Text style={[s.linkTxt, rtlText(isRTL)]}>{t('auth.hasAccount')}</Text>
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
  label: { fontFamily: fonts.medium, fontSize: 13, color: colors.text, marginTop: spacing.xs },
  chipRow: { flexDirection: 'row', gap: spacing.sm },
  chip: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  chipActive: { borderColor: colors.primary, backgroundColor: '#CCFBF1' },
  chipTxt: { fontSize: 12, color: colors.text, textAlign: 'center' },
  chipTxtActive: { color: colors.primary, fontFamily: fonts.semibold },
  error: { color: colors.danger, fontSize: 13 },
  note: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
  linkWrap: { paddingTop: spacing.xs, alignItems: 'center' },
  linkTxt: { color: colors.primary, fontFamily: fonts.semibold, fontSize: 13 },
})
