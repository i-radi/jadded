import React, { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AvatarEditor } from '@/components/account/AvatarEditor'
import { AuthGuard } from '@/components/AuthGuard'
import { WhatsAppOtpModal } from '@/components/auth/WhatsAppOtpModal'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { KeyboardSafeScrollView, KeyboardSafeView } from '@/components/ui/KeyboardSafeView'
import { Card } from '@/components/ui/Primitives'
import { useAuth } from '@/contexts/AuthContext'
import { useI18n } from '@/contexts/I18nContext'
import { ApiRequestError } from '@/lib/api/http'
import { ltrText, rtlText } from '@/lib/i18n/rtl-style'
import { getMe, updateProfile, type AuthUser, type AuthUserProfile } from '@/lib/services/auth.service'
import { colors, fonts, spacing } from '@/lib/theme'
import { describeApiError } from '@/lib/utils/auth-errors'
import { EGYPTIAN_MOBILE_REGEX, normalizeEgyptianPhone } from '@/lib/utils/phone'

const MERCHANT_WARNINGS = [
  'auth.merchantConfirm.badge',
  'auth.merchantConfirm.limit',
  'auth.merchantConfirm.ranking',
  'auth.merchantConfirm.permanent',
] as const

export default function EditProfileScreen() {
  const router = useRouter()
  const { session, updateUser } = useAuth()
  const { t, isRTL } = useI18n()

  const [profile, setProfile] = useState<AuthUserProfile | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [fullName, setFullName] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [showroomName, setShowroomName] = useState('')
  const [becomingMerchant, setBecomingMerchant] = useState(false)
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [takenPhone, setTakenPhone] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [otpVisible, setOtpVisible] = useState(false)

  const signedIn = Boolean(session)

  const load = useCallback(async () => {
    setLoadFailed(false)
    try {
      const me = await getMe()
      setProfile(me)
      setFullName(me.fullName ?? '')
      setPhoneNumber(me.phoneNumber ?? '')
      setShowroomName(me.showroomName ?? '')
    } catch {
      setLoadFailed(true)
    }
  }, [])

  useEffect(() => {
    if (signedIn) void load()
  }, [signedIn, load])

  const isMerchant = profile?.accountType === 'Merchant'
  const merchantFields = isMerchant || becomingMerchant
  const phone = phoneNumber.trim()
  const phoneValid = EGYPTIAN_MOBILE_REGEX.test(phone)
  const phoneError =
    phone.length > 0 && !phoneValid
      ? t('auth.phoneInvalid')
      : takenPhone !== null && phone === takenPhone
        ? t('auth.err.phoneInUse')
        : null
  const losesVerification =
    profile?.isPhoneVerified === true &&
    normalizeEgyptianPhone(phone) !== normalizeEgyptianPhone(profile.phoneNumber ?? '')
  const canSubmit =
    profile !== null &&
    fullName.trim().length >= 2 &&
    phoneValid &&
    (!merchantFields || showroomName.trim().length >= 2) &&
    !busy

  const handleSave = async () => {
    if (!canSubmit) return
    setBusy(true)
    setErrorMsg(null)
    setTakenPhone(null)
    setSaved(false)
    try {
      const updated = await updateProfile({
        fullName: fullName.trim(),
        phoneNumber: phone,
        // Never downgrades: a merchant stays a merchant whatever is on screen.
        accountType: merchantFields ? 'Merchant' : 'Individual',
        showroomName: merchantFields ? showroomName.trim() : undefined,
      })
      await updateUser(updated)
      // Re-read for the verification state the server decided.
      setProfile(await getMe().catch(() => profile))
      setBecomingMerchant(false)
      setSaved(true)
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'PHONE_ALREADY_IN_USE') setTakenPhone(phone)
      else setErrorMsg(describeApiError(err, t))
    } finally {
      setBusy(false)
    }
  }

  const applyAvatar = async (updated: AuthUser) => {
    setProfile((prev) => (prev ? { ...prev, avatarUrl: updated.avatarUrl ?? null } : prev))
    await updateUser(updated)
  }

  return (
    <AuthGuard returnTo="/account/edit">
      <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
        <KeyboardSafeView hasBottomSafeArea>
          <KeyboardSafeScrollView contentContainerStyle={s.scroll}>
            <TouchableOpacity onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/account'))}>
              <Text style={[s.back, rtlText(isRTL)]}>{t('common.back')}</Text>
            </TouchableOpacity>

            <Card style={{ gap: spacing.sm }}>
              <Text style={[s.title, rtlText(isRTL)]}>{t('profile.editTitle')}</Text>

              {profile === null ? (
                loadFailed ? (
                  <>
                    <Text style={[s.error, rtlText(isRTL)]} testID="edit-load-error">
                      {t('profile.loadFailed')}
                    </Text>
                    <Button label={t('common.retry')} onPress={() => void load()} />
                  </>
                ) : (
                  <ActivityIndicator color={colors.primary} />
                )
              ) : (
                <>
                  <AvatarEditor name={profile.fullName} avatarUrl={profile.avatarUrl} onUpdated={applyAvatar}>
                    <Text style={[s.muted, rtlText(isRTL)]}>{profile.email}</Text>
                    <Text style={[s.muted, rtlText(isRTL)]} testID="edit-account-type">
                      {`${t('auth.accountType')}: ${t(isMerchant ? 'auth.merchant' : 'auth.individual')}`}
                    </Text>
                  </AvatarEditor>

                  <Input label={t('auth.fullName')} value={fullName} onChangeText={setFullName} testID="edit-name" />
                  <Input
                    label={t('auth.phone')}
                    value={phoneNumber}
                    onChangeText={setPhoneNumber}
                    error={phoneError}
                    keyboardType="phone-pad"
                    style={ltrText}
                    testID="edit-phone"
                  />
                  {losesVerification ? (
                    <Text style={[s.warning, rtlText(isRTL)]} testID="edit-phone-warning">
                      {t('profile.phoneChangeWarning')}
                    </Text>
                  ) : null}

                  {merchantFields ? (
                    <Input
                      label={t('auth.showroomName')}
                      value={showroomName}
                      onChangeText={setShowroomName}
                      testID="edit-showroom"
                    />
                  ) : null}

                  {!isMerchant && !becomingMerchant ? (
                    <Button
                      label={t('profile.becomeMerchant')}
                      tone="plain"
                      onPress={() => setBecomingMerchant(true)}
                      testID="edit-become-merchant"
                    />
                  ) : null}
                  {becomingMerchant ? (
                    <View style={s.confirmBox} testID="merchant-confirm">
                      <Text style={[s.confirmTitle, rtlText(isRTL)]}>{t('auth.merchantConfirm.title')}</Text>
                      {MERCHANT_WARNINGS.map((key) => (
                        <Text key={key} style={[s.confirmTxt, rtlText(isRTL)]}>
                          {t(key)}
                        </Text>
                      ))}
                      <Button
                        label={t('common.cancel')}
                        tone="plain"
                        onPress={() => setBecomingMerchant(false)}
                        disabled={busy}
                        testID="edit-merchant-cancel"
                      />
                    </View>
                  ) : null}

                  {errorMsg ? (
                    <Text style={[s.error, rtlText(isRTL)]} testID="edit-error">
                      {errorMsg}
                    </Text>
                  ) : null}
                  {saved ? (
                    <Text style={[s.success, rtlText(isRTL)]} testID="edit-saved">
                      {t('profile.saved')}
                    </Text>
                  ) : null}
                  <Button
                    label={becomingMerchant ? t('auth.merchantConfirm.confirm') : t('common.save')}
                    onPress={() => void handleSave()}
                    disabled={!canSubmit}
                    loading={busy}
                    testID="edit-save"
                  />
                  {saved && profile.phoneNumber && profile.isPhoneVerified === false ? (
                    <Button
                      label={t('phoneOtp.verifyAction')}
                      tone="plain"
                      onPress={() => setOtpVisible(true)}
                      testID="edit-verify-phone"
                    />
                  ) : null}
                </>
              )}
            </Card>
          </KeyboardSafeScrollView>
        </KeyboardSafeView>

        <WhatsAppOtpModal
          visible={otpVisible}
          onClose={() => setOtpVisible(false)}
          onVerified={() => {
            setOtpVisible(false)
            setProfile((prev) => (prev ? { ...prev, isPhoneVerified: true } : prev))
          }}
          onPhoneMissing={() => setOtpVisible(false)}
        />
      </SafeAreaView>
    </AuthGuard>
  )
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.md },
  back: { fontFamily: fonts.semibold, fontSize: 14, color: colors.primary },
  title: { fontFamily: fonts.display, fontSize: 22, color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  warning: { fontFamily: fonts.medium, fontSize: 12.5, color: '#92400E' },
  error: { color: colors.danger, fontSize: 13 },
  success: { color: colors.primary, fontFamily: fonts.medium, fontSize: 13 },
  confirmBox: { borderWidth: 1, borderColor: colors.danger, borderRadius: 10, padding: spacing.sm, gap: spacing.xs },
  confirmTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  confirmTxt: { fontFamily: fonts.regular, fontSize: 13, color: colors.text },
})
