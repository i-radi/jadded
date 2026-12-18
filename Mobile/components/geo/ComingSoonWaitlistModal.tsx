import React, { useEffect, useState } from 'react'
import { Modal, StyleSheet, Text, View } from 'react-native'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView'
import { Card } from '@/components/ui/Primitives'
import { useAuth } from '@/contexts/AuthContext'
import { useI18n } from '@/contexts/I18nContext'
import { ApiRequestError } from '@/lib/api/http'
import { rtlText } from '@/lib/i18n/rtl-style'
import {
  joinGeoWaitlist,
  type DistrictCatalogDto,
  type GovernorateCatalogDto,
} from '@/lib/services/geo.service'
import { colors, fonts, spacing } from '@/lib/theme'
import { isValidEmail } from '@/lib/utils/format'

const EGYPTIAN_MOBILE_REGEX = /^(\+20|0)?1[0125]\d{8}$/

export interface ComingSoonWaitlistModalProps {
  visible: boolean
  governorate: GovernorateCatalogDto | null
  district: DistrictCatalogDto | null
  onClose: () => void
  onBrowseAlexandria: () => void
}

export function ComingSoonWaitlistModal({
  visible,
  governorate,
  district,
  onClose,
  onBrowseAlexandria,
}: ComingSoonWaitlistModalProps) {
  const { user } = useAuth()
  const { t, lang, isRTL } = useI18n()

  const [phoneNumber, setPhoneNumber] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [resultMsg, setResultMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!visible) return
    setEmail(user?.email ?? '')
    setErrorMsg(null)
    setResultMsg(null)
  }, [visible, user?.email])

  if (!governorate) return null

  const areaName = district
    ? lang === 'ar'
      ? `${district.nameAr}، ${governorate.nameAr}`
      : `${district.nameEn}, ${governorate.nameEn}`
    : lang === 'ar'
      ? governorate.nameAr
      : governorate.nameEn

  const trimmedPhone = phoneNumber.trim()
  const trimmedEmail = email.trim()
  const phoneValid = trimmedPhone.length > 0 && EGYPTIAN_MOBILE_REGEX.test(trimmedPhone)
  const emailValid = trimmedEmail.length > 0 && isValidEmail(trimmedEmail)
  const phoneError = trimmedPhone.length > 0 && !phoneValid ? t('auth.phoneInvalid') : null
  const emailError = trimmedEmail.length > 0 && !emailValid ? t('auth.emailInvalid') : null

  const handleSubmit = async () => {
    if (!phoneValid && !emailValid) {
      setErrorMsg(t('geo.waitlistContactRequired'))
      return
    }
    if (phoneError || emailError) return

    setBusy(true)
    setErrorMsg(null)
    setResultMsg(null)
    try {
      const res = await joinGeoWaitlist({
        governorateId: governorate.id,
        districtId: district?.id ?? null,
        phoneNumber: phoneValid ? trimmedPhone : null,
        email: emailValid ? trimmedEmail : null,
      })
      setResultMsg(
        res.alreadyJoined
          ? t('geo.waitlistAlreadyJoined', { area: areaName })
          : t('geo.waitlistJoined', { area: areaName }),
      )
    } catch (err) {
      if (err instanceof ApiRequestError) {
        if (err.code === 'GEO_AREA_ALREADY_ACTIVE') {
          setErrorMsg(t('geo.areaAlreadyActive'))
        } else if (err.code === 'RATE_LIMITED' || err.code === 'OTP_RATE_LIMITED') {
          setErrorMsg(t('geo.waitlistRateLimited'))
        } else {
          setErrorMsg(t('common.errorGeneric'))
        }
      } else {
        setErrorMsg(t('common.errorGeneric'))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardSafeView>
        <View style={s.backdrop}>
          <Card style={s.modalCard}>
            <Text style={[s.title, rtlText(isRTL)]}>{t('geo.waitlistTitle', { area: areaName })}</Text>
            <Text style={[s.subtitle, rtlText(isRTL)]}>{t('geo.waitlistSubtitle')}</Text>

            {errorMsg ? <Text style={[s.error, rtlText(isRTL)]}>{errorMsg}</Text> : null}
            {resultMsg ? <Text style={[s.success, rtlText(isRTL)]}>{resultMsg}</Text> : null}

            {!resultMsg ? (
              <>
                <Input
                  label={t('geo.waitlistPhone')}
                  value={phoneNumber}
                  onChangeText={setPhoneNumber}
                  error={phoneError}
                  keyboardType="phone-pad"
                  testID="waitlist-phone-input"
                />
                <Input
                  label={t('geo.waitlistEmail')}
                  value={email}
                  onChangeText={setEmail}
                  error={emailError}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  testID="waitlist-email-input"
                />
                <Button
                  label={t('geo.waitlistJoinBtn')}
                  onPress={handleSubmit}
                  loading={busy}
                  disabled={busy}
                  testID="waitlist-submit-button"
                />
              </>
            ) : null}

            <Button
              label={t('geo.browseAlexandria')}
              tone={resultMsg ? 'primary' : 'plain'}
              onPress={onBrowseAlexandria}
              testID="waitlist-browse-alexandria-button"
            />
            <Button label={t('common.cancel')} tone="plain" onPress={onClose} />
          </Card>
        </View>
      </KeyboardSafeView>
    </Modal>
  )
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    gap: spacing.sm,
  },
  title: { fontFamily: fonts.display, fontSize: 18, color: colors.text },
  subtitle: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  error: { color: colors.danger, fontSize: 13 },
  success: { color: colors.success, fontFamily: fonts.medium, fontSize: 13.5 },
})
