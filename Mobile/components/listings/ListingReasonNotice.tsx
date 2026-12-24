import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useI18n } from '@/contexts/I18nContext'
import { rtlText } from '@/lib/i18n/rtl-style'
import { colors, fonts, radii, spacing } from '@/lib/theme'
import { listingReason, type ListingReasonInput } from '@/lib/utils/listing-reason'

export function ListingReasonNotice({ listing, testID }: { listing: ListingReasonInput; testID?: string }) {
  const { t, isRTL } = useI18n()
  const reason = listingReason(listing)
  if (!reason) return null

  return (
    <View style={s.box} testID={testID}>
      <Text style={[s.text, rtlText(isRTL)]}>{t(reason.textKey)}</Text>
      {reason.noteKey ? (
        <Text style={[s.note, rtlText(isRTL)]}>{t(reason.noteKey, { note: listing.moderationNote ?? '' })}</Text>
      ) : null}
    </View>
  )
}

const s = StyleSheet.create({
  box: { backgroundColor: '#FEE2E2', borderRadius: radii.sm, padding: spacing.sm, gap: spacing.xs },
  text: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.danger },
  note: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.text },
})
