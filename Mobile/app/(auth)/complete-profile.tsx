import React, { useEffect, useRef, useState } from 'react'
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
import { ltrText, rtlText } from '@/lib/i18n/rtl-style'
import { getMe, updateProfile, type UserAccountType } from '@/lib/services/auth.service'
import { colors, fonts, spacing } from '@/lib/theme'
import { describeApiError } from '@/lib/utils/auth-errors'
import { EGYPTIAN_MOBILE_REGEX } from '@/lib/utils/phone'
import { sanitizeReturnTo } from '@/lib/utils/listing-display'

const MERCHANT_WARNINGS = [
  'auth.merchantConfirm.badge',
  'auth.merchantConfirm.limit',
  'auth.merchantConfirm.ranking',
  'auth.merchantConfirm.permanent',
] as const

export default function CompleteProfileScreen() {
  const router = useRouter()
  const returnTo = sanitizeReturnTo(useLocalSearchParams<{ returnTo?: string }>().returnTo)
  const leave = () => {
    if (returnTo) router.dismissTo(returnTo as Href)
    else router.replace('/(tabs)')
  }
  const { user, updateUser } = useAuth()
  const { t, isRTL } = useI18n()
  const switchLanguage = useLanguageSwitch()

  const [fullName, setFullName] = useState(user?.fullName ?? '')
  const didPrefillRef = useRef(Boolean(user?.fullName))
  const [phoneNumber, setPhoneNumber] = useState('')
  const [accountType, setAccountType] = useState<UserAccountType>('Individual')
  const [showroomName, setShowroomName] = useState('')
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  // The number the server refused; the field error disappears once it is edited.
  const [takenPhone, setTakenPhone] = useState<string | null>(null)
  const [confirmingMerchant, setConfirmingMerchant] = useState(false)
  // A merchant cannot go back to being an individual.
  const [isMerchant, setIsMerchant] = useState(false)

  // Fills what the account already has, without overwriting anything typed meanwhile.
  useEffect(() => {
    let active = true
    const prefill = async () => {
      const me = await getMe()
      if (!active || !me) return
      setFullName((value) => value || me.fullName || '')
      setPhoneNumber((value) => value || me.phoneNumber || '')
      setShowroomName((value) => value || me.showroomName || '')
      if (me.accountType === 'Merchant') {
        setIsMerchant(true)
        setAccountType('Merchant')
      }
    }
    void prefill().catch(() => {})
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!didPrefillRef.current && user?.fullName) {
      didPrefillRef.current = true
      setFullName(user.fullName)
    }
  }, [user?.fullName])

  const phoneValid = EGYPTIAN_MOBILE_REGEX.test(phoneNumber.trim())
  const phoneError =
    phoneNumber.length > 0 && !phoneValid
      ? t('auth.phoneInvalid')
      : takenPhone !== null && phoneNumber.trim() === takenPhone
        ? t('auth.err.phoneInUse')
        : null
  const showroomValid = accountType === 'Individual' || showroomName.trim().length >= 2

  const canSubmit = fullName.trim().length >= 2 && phoneValid && showroomValid && !busy

  const selectAccountType = (type: UserAccountType) => {
    setAccountType(type)
    setConfirmingMerchant(false)
  }

  const cancelMerchant = () => selectAccountType('Individual')

  const save = async () => {
    setBusy(true)
    setErrorMsg(null)
    setTakenPhone(null)
    try {
      const updatedUser = await updateProfile({
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim(),
        accountType,
        showroomName: accountType === 'Merchant' ? showroomName.trim() : undefined,
      })
      await updateUser(updatedUser)
      leave()
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'PHONE_ALREADY_IN_USE') {
        setTakenPhone(phoneNumber.trim())
        setConfirmingMerchant(false)
      } else {
        setErrorMsg(describeApiError(err, t))
      }
    } finally {
      setBusy(false)
    }
  }

  const handleSave = async () => {
    if (!canSubmit) return
    if (accountType === 'Merchant') {
      // Becoming a merchant is one-way, so warn first unless the account already is one.
      // When the current type cannot be read, warn anyway.
      setBusy(true)
      const profile = await getMe().catch(() => null)
      if (profile?.accountType !== 'Merchant') {
        setBusy(false)
        setConfirmingMerchant(true)
        return
      }
    }
    await save()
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
            <Text style={[s.title, rtlText(isRTL)]}>{t('auth.completeProfileTitle')}</Text>
            <Text style={[s.subtitle, rtlText(isRTL)]}>{t('auth.completeProfileSubtitle')}</Text>
            {errorMsg ? <Text style={[s.error, rtlText(isRTL)]}>{errorMsg}</Text> : null}

            <Input label={t('auth.fullName')} value={fullName} onChangeText={setFullName} />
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
                onPress={() => selectAccountType('Individual')}
                disabled={isMerchant}
                accessibilityState={{ disabled: isMerchant }}
                testID="account-type-individual"
              >
                <Text style={[s.chipTxt, accountType === 'Individual' && s.chipTxtActive]}>
                  {t('auth.individual')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.chip, accountType === 'Merchant' && s.chipActive]}
                onPress={() => selectAccountType('Merchant')}
              >
                <Text style={[s.chipTxt, accountType === 'Merchant' && s.chipTxtActive]}>
                  {t('auth.merchant')}
                </Text>
              </TouchableOpacity>
            </View>

            {accountType === 'Merchant' ? (
              <Input label={t('auth.showroomName')} value={showroomName} onChangeText={setShowroomName} />
            ) : null}

            {confirmingMerchant && accountType === 'Merchant' ? (
              <View style={s.confirmBox} testID="merchant-confirm">
                <Text style={[s.confirmTitle, rtlText(isRTL)]}>{t('auth.merchantConfirm.title')}</Text>
                {MERCHANT_WARNINGS.map((key) => (
                  <Text key={key} style={[s.confirmTxt, rtlText(isRTL)]}>
                    {t(key)}
                  </Text>
                ))}
                <Button
                  label={t('auth.merchantConfirm.confirm')}
                  onPress={() => void save()}
                  disabled={!canSubmit}
                  loading={busy}
                  testID="merchant-confirm-button"
                />
                <Button
                  label={t('common.cancel')}
                  tone="plain"
                  onPress={cancelMerchant}
                  disabled={busy}
                  testID="merchant-cancel-button"
                />
              </View>
            ) : (
              <Button
                label={t('auth.saveProfile')}
                onPress={handleSave}
                disabled={!canSubmit}
                loading={busy}
                testID="save-profile-button"
              />
            )}
            <Button
              label={t('auth.skipForNow')}
              tone="plain"
              onPress={leave}
              disabled={busy}
              testID="skip-profile-button"
            />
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
  confirmBox: {
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 10,
    padding: spacing.sm,
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  confirmTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  confirmTxt: { fontFamily: fonts.regular, fontSize: 13, color: colors.text },
})
