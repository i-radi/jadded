import React, { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView'
import { Card } from '@/components/ui/Primitives'
import { useI18n } from '@/contexts/I18nContext'
import { ApiRequestError } from '@/lib/api/http'
import { rtlText } from '@/lib/i18n/rtl-style'
import { sendWhatsAppOtp, verifyWhatsAppOtp } from '@/lib/services/auth.service'
import { colors, fonts, spacing } from '@/lib/theme'
import { describeSubscriptionError } from '@/lib/utils/subscription-errors'

const DEFAULT_COOLDOWN_SECONDS = 60

export interface WhatsAppOtpModalProps {
  visible: boolean
  onClose: () => void
  /** Called once the phone is verified (also when the API says it already was). */
  onVerified: () => void
  /** The profile has no phone number yet: the caller should send the user to complete it. */
  onPhoneMissing?: () => void
}

/**
 * WhatsApp phone verification (STORY-006). Sends the code as soon as it opens, then takes the
 * 6 digits with a 60 s resend countdown. Mirrors the email OTP screen.
 */
export function WhatsAppOtpModal({ visible, onClose, onVerified, onPhoneMissing }: WhatsAppOtpModalProps) {
  const { t, isRTL } = useI18n()

  const [code, setCode] = useState('')
  const [sending, setSending] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [phoneMissing, setPhoneMissing] = useState(false)
  const [unavailable, setUnavailable] = useState(false)

  const onVerifiedRef = useRef(onVerified)
  onVerifiedRef.current = onVerified

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  const send = useCallback(async () => {
    setSending(true)
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      const res = await sendWhatsAppOtp()
      setCooldown(res.resendAfterSeconds > 0 ? res.resendAfterSeconds : DEFAULT_COOLDOWN_SECONDS)
      setStatusMsg(t('phoneOtp.sent'))
    } catch (err) {
      const errCode = err instanceof ApiRequestError ? err.code : null
      if (errCode === 'PHONE_ALREADY_VERIFIED') {
        onVerifiedRef.current()
        return
      }
      if (errCode === 'OTP_RATE_LIMITED') {
        // A code sent a moment ago is still valid, so keep the entry field usable.
        setCooldown(DEFAULT_COOLDOWN_SECONDS)
      }
      if (errCode === 'PROFILE_PHONE_REQUIRED') setPhoneMissing(true)
      if (errCode === 'WHATSAPP_OTP_UNAVAILABLE') setUnavailable(true)
      setErrorMsg(describeSubscriptionError(err, t))
    } finally {
      setSending(false)
    }
  }, [t])

  // Reset and send a fresh code every time the modal opens.
  useEffect(() => {
    if (!visible) return
    setCode('')
    setCooldown(0)
    setErrorMsg(null)
    setStatusMsg(null)
    setPhoneMissing(false)
    setUnavailable(false)
    void send()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible])

  const handleCodeChange = (value: string) => {
    setCode(value.replace(/\D/g, '').slice(0, 6))
    if (errorMsg) setErrorMsg(null)
  }

  const blocked = phoneMissing || unavailable
  const canVerify = code.length === 6 && !verifying && !blocked
  const canResend = cooldown === 0 && !sending && !verifying && !phoneMissing

  const handleVerify = async () => {
    if (!canVerify) return
    setVerifying(true)
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      await verifyWhatsAppOtp(code)
      onVerified()
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'OTP_RATE_LIMITED') {
        setCooldown(DEFAULT_COOLDOWN_SECONDS)
      }
      setErrorMsg(describeSubscriptionError(err, t))
    } finally {
      setVerifying(false)
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardSafeView>
        <View style={s.backdrop}>
          <Card style={s.modalCard}>
            <ScrollView contentContainerStyle={s.scrollContent} keyboardShouldPersistTaps="handled">
              <Text style={[s.title, rtlText(isRTL)]}>{t('phoneOtp.title')}</Text>
              <Text style={[s.subtitle, rtlText(isRTL)]}>{t('phoneOtp.subtitle')}</Text>

              {sending && !statusMsg && !errorMsg ? (
                <View style={s.sendingRow}>
                  <ActivityIndicator color={colors.primary} />
                  <Text style={[s.status, rtlText(isRTL)]}>{t('phoneOtp.sending')}</Text>
                </View>
              ) : null}
              {errorMsg ? (
                <Text style={[s.error, rtlText(isRTL)]} testID="phone-otp-error">
                  {errorMsg}
                </Text>
              ) : null}
              {statusMsg ? <Text style={[s.status, rtlText(isRTL)]}>{statusMsg}</Text> : null}

              {phoneMissing ? (
                onPhoneMissing ? (
                  <Button
                    label={t('phoneOtp.completeProfile')}
                    onPress={onPhoneMissing}
                    testID="phone-otp-complete-profile-button"
                  />
                ) : null
              ) : (
                <>
                  <Input
                    label={t('auth.otpLabel')}
                    placeholder={t('auth.otpPlaceholder')}
                    value={code}
                    onChangeText={handleCodeChange}
                    keyboardType="number-pad"
                    maxLength={6}
                    textContentType="oneTimeCode"
                    autoComplete="one-time-code"
                    editable={!blocked}
                    testID="phone-otp-input"
                  />

                  <Button
                    label={t('phoneOtp.verifyBtn')}
                    onPress={handleVerify}
                    disabled={!canVerify}
                    loading={verifying}
                    testID="phone-otp-verify-button"
                  />

                  <Button
                    label={
                      cooldown > 0 ? t('auth.resendCountdown', { seconds: cooldown }) : t('auth.resendCode')
                    }
                    tone="plain"
                    onPress={() => void send()}
                    disabled={!canResend}
                    loading={sending}
                    testID="phone-otp-resend-button"
                  />
                </>
              )}

              <Button
                label={t('common.cancel')}
                tone="plain"
                onPress={onClose}
                disabled={verifying}
                testID="phone-otp-cancel-button"
              />
            </ScrollView>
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
  modalCard: { maxHeight: '85%' },
  scrollContent: { gap: spacing.sm },
  title: { fontFamily: fonts.display, fontSize: 18, color: colors.text },
  subtitle: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  sendingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  error: { color: colors.danger, fontSize: 13 },
  status: { color: colors.primary, fontFamily: fonts.medium, fontSize: 13 },
})
