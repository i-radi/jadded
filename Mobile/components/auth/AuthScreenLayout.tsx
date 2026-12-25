import React from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { KeyboardSafeScrollView, KeyboardSafeView } from '@/components/ui/KeyboardSafeView'
import { Card } from '@/components/ui/Primitives'
import { useI18n } from '@/contexts/I18nContext'
import { useLanguageSwitch } from '@/hooks/useLanguageSwitch'
import { rtlText } from '@/lib/i18n/rtl-style'
import { colors, fonts, spacing } from '@/lib/theme'

/** Language switch, brand header and card shared by the password recovery screens. */
export function AuthScreenLayout({ title, children }: { title: string; children: React.ReactNode }) {
  const { t, isRTL } = useI18n()
  const switchLanguage = useLanguageSwitch()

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
            <Text style={[s.title, rtlText(isRTL)]}>{title}</Text>
            {children}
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
})
