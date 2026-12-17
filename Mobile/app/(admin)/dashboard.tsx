import React from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Card } from '@/components/ui/Primitives'
import { useI18n } from '@/contexts/I18nContext'
import { rtlText } from '@/lib/i18n/rtl-style'
import { colors, fonts, spacing } from '@/lib/theme'

export default function AdminDashboardScreen() {
  const router = useRouter()
  const { t, isRTL } = useI18n()

  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <View style={s.container}>
        <Text style={[s.title, rtlText(isRTL)]}>{t('admin.dashboard')}</Text>
        <View style={s.grid}>
          <TouchableOpacity style={s.tile} onPress={() => router.push('/(admin)/items')}>
            <Card>
              <Text style={[s.tileTitle, rtlText(isRTL)]}>{t('admin.itemsQueue')}</Text>
            </Card>
          </TouchableOpacity>
          <TouchableOpacity style={s.tile} onPress={() => router.push('/(admin)/products')}>
            <Card>
              <Text style={[s.tileTitle, rtlText(isRTL)]}>{t('admin.productsTable')}</Text>
            </Card>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { padding: spacing.lg, gap: spacing.lg },
  title: { fontFamily: fonts.display, fontSize: 22, color: colors.text },
  grid: { gap: spacing.md },
  tile: { width: '100%' },
  tileTitle: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
})
