import React from 'react'
import { StyleSheet, Text, TouchableOpacity } from 'react-native'
import { useRouter } from 'expo-router'
import { useI18n } from '@/contexts/I18nContext'
import { colors, fonts } from '@/lib/theme'

export function TermsNotice() {
  const router = useRouter()
  const { t } = useI18n()

  return (
    <TouchableOpacity onPress={() => router.push('/legal')} accessibilityRole="link" testID="terms-notice">
      <Text style={s.text}>{t('legal.acceptNotice')}</Text>
    </TouchableOpacity>
  )
}

const s = StyleSheet.create({
  text: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
    textDecorationLine: 'underline',
  },
})
