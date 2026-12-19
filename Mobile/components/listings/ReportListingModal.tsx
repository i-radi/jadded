import React, { useEffect, useState } from 'react'
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView'
import { Card } from '@/components/ui/Primitives'
import { useI18n } from '@/contexts/I18nContext'
import { ApiRequestError } from '@/lib/api/http'
import { rtlText } from '@/lib/i18n/rtl-style'
import {
  reportListing,
  type CreateListingReportResponse,
  type ListingReportReason,
} from '@/lib/services/listings.service'
import { colors, fonts, radii, spacing } from '@/lib/theme'

const REPORT_REASONS: ListingReportReason[] = [
  'FakePrice',
  'MisleadingCondition',
  'DisguisedMerchant',
  'AlreadySold',
  'Scam',
  'Inappropriate',
]

export interface ReportListingModalProps {
  listingId: string
  visible: boolean
  onClose: () => void
  onSubmitted?: (res: CreateListingReportResponse) => void
}

export function ReportListingModal({
  listingId,
  visible,
  onClose,
  onSubmitted,
}: ReportListingModalProps) {
  const { t, isRTL } = useI18n()

  const [reason, setReason] = useState<ListingReportReason>('FakePrice')
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    if (!visible) return
    setReason('FakePrice')
    setDetails('')
    setErrorMsg(null)
    setSubmitted(false)
  }, [visible, listingId])

  const mapReportError = (err: unknown): string => {
    if (err instanceof ApiRequestError) {
      switch (err.code) {
        case 'CANNOT_REPORT_OWN_LISTING':
          return t('listings.report.errOwnListing')
        case 'LISTING_NOT_REPORTABLE':
          return t('listings.report.errNotReportable')
        case 'DUPLICATE_REPORT':
          return t('listings.report.errDuplicate')
        case 'RATE_LIMITED':
        case 'OTP_RATE_LIMITED':
          return t('listings.report.errRateLimited')
        default:
          return t('common.errorGeneric')
      }
    }
    return t('common.errorGeneric')
  }

  const handleSubmit = async () => {
    if (busy) return
    setBusy(true)
    setErrorMsg(null)
    try {
      const trimmedDetails = details.trim()
      const res = await reportListing(listingId, {
        reason,
        details: trimmedDetails.length > 0 ? trimmedDetails : null,
      })
      setSubmitted(true)
      onSubmitted?.(res)
    } catch (err) {
      setErrorMsg(mapReportError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardSafeView>
        <View style={s.backdrop}>
          <Card style={s.modalCard}>
            <ScrollView contentContainerStyle={s.scrollContent}>
              <Text style={[s.title, rtlText(isRTL)]}>{t('listings.report.title')}</Text>
              <Text style={[s.subtitle, rtlText(isRTL)]}>{t('listings.report.subtitle')}</Text>

              {errorMsg ? <Text style={[s.error, rtlText(isRTL)]}>{errorMsg}</Text> : null}
              {submitted ? (
                <Text style={[s.success, rtlText(isRTL)]}>{t('listings.report.submitted')}</Text>
              ) : (
                <>
                  <View style={s.reasonsList}>
                    {REPORT_REASONS.map((item) => {
                      const active = item === reason
                      return (
                        <TouchableOpacity
                          key={item}
                          style={[s.reasonRow, active && s.reasonRowActive]}
                          onPress={() => setReason(item)}
                          testID={`report-reason-${item}`}
                        >
                          <Text style={[s.reasonTxt, active && s.reasonTxtActive, rtlText(isRTL)]}>
                            {t(`listings.report.reason.${item}`)}
                          </Text>
                        </TouchableOpacity>
                      )
                    })}
                  </View>

                  <Input
                    label={t('listings.report.detailsLabel')}
                    placeholder={t('listings.report.detailsPlaceholder')}
                    value={details}
                    onChangeText={setDetails}
                    maxLength={500}
                    multiline
                    numberOfLines={3}
                    style={s.multiline}
                    testID="report-details-input"
                  />

                  <Button
                    label={t('listings.report.submit')}
                    tone="danger"
                    onPress={handleSubmit}
                    loading={busy}
                    disabled={busy}
                    testID="report-submit-button"
                  />
                </>
              )}

              <Button label={t('common.cancel')} tone="plain" onPress={onClose} disabled={busy} />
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
  modalCard: {
    maxHeight: '85%',
  },
  scrollContent: {
    gap: spacing.sm,
  },
  title: { fontFamily: fonts.display, fontSize: 18, color: colors.text },
  subtitle: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  reasonsList: { gap: spacing.xs },
  reasonRow: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  reasonRowActive: {
    borderColor: colors.danger,
    backgroundColor: '#FEE2E2',
  },
  reasonTxt: { fontFamily: fonts.medium, fontSize: 13.5, color: colors.text },
  reasonTxtActive: { fontFamily: fonts.semibold, color: colors.danger },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  error: { color: colors.danger, fontSize: 13 },
  success: { color: colors.success, fontFamily: fonts.medium, fontSize: 13.5 },
})
