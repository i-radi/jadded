import React from 'react'
import { Linking, StyleSheet, Text, TouchableOpacity } from 'react-native'
import { useI18n } from '@/contexts/I18nContext'
import { rtlText } from '@/lib/i18n/rtl-style'
import { colors, fonts } from '@/lib/theme'
import { buildLegalUrl, type LegalPage } from '@/lib/utils/legal-links'

/** Opens a legal page on the Web; renders nothing when this build has no Web address. */
export function LegalLink({ page }: { page: LegalPage }) {
  const { t, lang, isRTL } = useI18n()
  const url = buildLegalUrl(page, lang)
  if (!url) return null

  return (
    <TouchableOpacity
      style={s.row}
      onPress={() => void Linking.openURL(url).catch(() => {})}
      accessibilityRole="link"
      testID={`legal-link-${page}`}
    >
      <Text style={[s.text, rtlText(isRTL)]}>{t(`legal.page.${page}`)}</Text>
    </TouchableOpacity>
  )
}

const s = StyleSheet.create({
  row: { paddingVertical: 6 },
  text: { fontFamily: fonts.semibold, fontSize: 14, color: colors.primary },
})
