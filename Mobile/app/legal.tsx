import React from 'react'
import { ScrollView, StyleSheet, Text, TouchableOpacity } from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { LegalLink } from '@/components/legal/LegalLink'
import { Card } from '@/components/ui/Primitives'
import { useI18n } from '@/contexts/I18nContext'
import { rtlText } from '@/lib/i18n/rtl-style'
import { colors, fonts, spacing } from '@/lib/theme'
import { buildLegalUrl, LEGAL_PAGES } from '@/lib/utils/legal-links'

export default function LegalScreen() {
  const router = useRouter()
  const { t, lang, isRTL } = useI18n()

  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={s.scroll}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={[s.back, rtlText(isRTL)]}>{t('common.back')}</Text>
        </TouchableOpacity>

        <Card style={{ gap: spacing.xs }}>
          <Text style={[s.heading, rtlText(isRTL)]}>{t('legal.safetyTitle')}</Text>
          <Text style={[s.body, rtlText(isRTL)]}>{t('legal.safetyBody')}</Text>
        </Card>

        <Card style={{ gap: spacing.xs }}>
          <Text style={[s.heading, rtlText(isRTL)]}>{t('legal.termsTitle')}</Text>
          <Text style={[s.body, rtlText(isRTL)]}>{t('legal.termsBody')}</Text>
        </Card>

        <Card style={{ gap: spacing.xs }}>
          <Text style={[s.heading, rtlText(isRTL)]}>{t('legal.privacyTitle')}</Text>
          <Text style={[s.body, rtlText(isRTL)]}>{t('legal.privacyBody')}</Text>
        </Card>
        {buildLegalUrl('terms', lang) ? (
          <Card style={{ gap: spacing.xs }}>
            <Text style={[s.heading, rtlText(isRTL)]}>{t('legal.pagesTitle')}</Text>
            {LEGAL_PAGES.map((page) => (
              <LegalLink key={page} page={page} />
            ))}
          </Card>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.md },
  back: { fontFamily: fonts.semibold, fontSize: 14, color: colors.primary },
  heading: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  body: { fontSize: 14, lineHeight: 22, color: colors.textMuted },
})
